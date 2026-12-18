const API_BASE = "/api/audit";

async function parseErrorResponse(res) {
  let detail = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    if (body?.detail) {
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    }
  } catch {
    // ignore JSON parse failure
  }
  throw new Error(detail);
}

export async function verifyFileIntegrity(originalFile, suspectFile, chunkSize = 65536) {
  const form = new FormData();
  form.append("original_file", originalFile);
  form.append("suspect_file", suspectFile);
  form.append("chunk_size", String(chunkSize));

  const res = await fetch(`${API_BASE}/verify-file`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) await parseErrorResponse(res);
  return res.json();
}

export async function exportSingleFileProof(file, leafIndex = 0, chunkSize = 65536) {
  const form = new FormData();
  form.append("file", file);
  form.append("leaf_index", String(leafIndex));
  form.append("chunk_size", String(chunkSize));

  const res = await fetch(`${API_BASE}/export-proof`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) await parseErrorResponse(res);
  return res.json();
}

export async function exportMultiFileProof(files, leafIndex = 0, sortByName = false) {
  const form = new FormData();
  for (const f of files) {
    form.append("files", f);
  }
  form.append("leaf_index", String(leafIndex));
  form.append("sort_by_name", String(sortByName));

  const res = await fetch(`${API_BASE}/export-multi-proof`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) await parseErrorResponse(res);
  return res.json();
}

export async function verifyStandaloneProof(file, proofFile, expectedRoot = "") {
  const form = new FormData();
  form.append("file", file);
  if (proofFile instanceof File || proofFile instanceof Blob) {
    form.append("proof_file", proofFile);
  } else if (typeof proofFile === "string") {
    form.append("proof_json", proofFile);
  }
  if (expectedRoot && expectedRoot.trim()) {
    form.append("expected_root", expectedRoot.trim());
  }

  const res = await fetch(`${API_BASE}/verify-proof`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) await parseErrorResponse(res);
  return res.json();
}
