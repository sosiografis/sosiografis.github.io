// Klien GitHub REST API (dari browser) — membaca dan menyimpan berkas di repositori.
// Token dikirim lewat header Authorization, tidak pernah lewat URL.

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(message, status = 0, body = null) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.body = body;
  }
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function base64ToText(b64) {
  return new TextDecoder('utf-8').decode(base64ToBytes(b64));
}

export function textToBase64(text) {
  return bytesToBase64(new TextEncoder().encode(text));
}

function messageFor(status, data) {
  const raw = data?.message || '';
  if (status === 401) return 'Token tidak valid atau sudah kedaluwarsa. Buat token baru lalu hubungkan kembali.';
  if (status === 403) {
    if (/rate limit/i.test(raw)) return 'Batas permintaan GitHub tercapai. Tunggu beberapa menit lalu coba lagi.';
    return 'Token tidak punya izin untuk aksi ini. Pastikan izin “Contents: Read and write” sudah diberikan.';
  }
  if (status === 404) return 'Berkas, branch, atau repositori tidak ditemukan. Periksa nama repo dan branch, serta izin token.';
  if (status === 409) return 'Berkas berubah di GitHub sejak terakhir dimuat. Muat ulang konten, lalu simpan lagi.';
  if (status === 422) return `GitHub menolak perubahan: ${raw || 'data tidak valid'}.`;
  return raw ? `GitHub menjawab ${status}: ${raw}` : `GitHub menjawab ${status}.`;
}

export function createClient({ token, repo, branch }) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  async function request(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch {
      throw new GitHubError('Gagal terhubung ke GitHub. Periksa koneksi internetmu.', 0);
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) throw new GitHubError(messageFor(res.status, data), res.status, data);
    return data;
  }

  const repoPath = `/repos/${repo}`;
  const ref = `ref=${encodeURIComponent(branch)}`;

  return {
    repo,
    branch,
    whoami: () => request('/user'),
    repoInfo: () => request(repoPath),
    branchInfo: () => request(`${repoPath}/branches/${encodeURIComponent(branch)}`),
    /** Isi berkas: { text, sha, size }. */
    async getFile(path) {
      const data = await request(`${repoPath}/contents/${path}?${ref}`);
      if (Array.isArray(data)) throw new GitHubError(`${path} adalah folder, bukan berkas.`, 0);
      if (data.encoding !== 'base64' || !data.content) {
        throw new GitHubError(`Berkas ${path} terlalu besar untuk dimuat lewat API.`, 0);
      }
      return { text: base64ToText(data.content), bytes: base64ToBytes(data.content), sha: data.sha, size: data.size };
    },
    /** Simpan berkas (buat baru bila sha kosong). Mengembalikan { sha, commitUrl }. */
    async putFile(path, { content, message, sha }) {
      const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
      const data = await request(`${repoPath}/contents/${path}`, {
        method: 'PUT',
        body: { message, content: bytesToBase64(bytes), branch, ...(sha ? { sha } : {}) },
      });
      return { sha: data.content.sha, commitUrl: data.commit?.html_url || '' };
    },
    async deleteFile(path, { message, sha }) {
      const data = await request(`${repoPath}/contents/${path}`, { method: 'DELETE', body: { message, sha, branch } });
      return { commitUrl: data.commit?.html_url || '' };
    },
    /** Daftar berkas dalam folder. */
    listDir(path) {
      return request(`${repoPath}/contents/${path}?${ref}`);
    },
    /** Issue repositori (pull request tidak ikut). */
    async listIssues({ labels = '', state = 'open', perPage = 50 } = {}) {
      const query = new URLSearchParams({ state, per_page: String(perPage) });
      if (labels) query.set('labels', labels);
      const data = await request(`${repoPath}/issues?${query}`);
      return (Array.isArray(data) ? data : [])
        .filter((item) => !item.pull_request)
        .map((item) => ({
          number: item.number,
          title: item.title || '',
          body: item.body || '',
          url: item.html_url || '',
          createdAt: item.created_at || '',
          user: item.user?.login || '',
          comments: item.comments || 0,
          labels: (item.labels || []).map((label) => (typeof label === 'string' ? label : label.name)).filter(Boolean),
        }));
    },
    /** Commit terakhir di branch. */
    async lastCommit() {
      const data = await request(`${repoPath}/commits?sha=${encodeURIComponent(branch)}&per_page=1`);
      const c = data?.[0];
      if (!c) return null;
      return {
        sha: c.sha.slice(0, 7),
        message: (c.commit?.message || '').split('\n')[0],
        date: c.commit?.committer?.date || '',
        url: c.html_url,
        author: c.commit?.author?.name || '',
      };
    },
    /** Menjalankan terakhir workflow (bisa null bila token tanpa izin Actions). */
    async lastRun() {
      try {
        const data = await request(`${repoPath}/actions/runs?per_page=1`);
        const r = data?.workflow_runs?.[0];
        if (!r) return null;
        return { status: r.status, conclusion: r.conclusion, url: r.html_url, name: r.name, createdAt: r.created_at };
      } catch {
        return null;
      }
    },
  };
}
