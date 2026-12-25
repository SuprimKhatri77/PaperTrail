"use client";

import { useCallback, useState } from "react";

/*
 * The browser's side of an upload (see lib/storage/uploads.ts): sign, PUT
 * each file straight to storage with progress, then complete. Resolves to
 * the stored files in the order given; throws an Error whose message can be
 * shown as it is.
 */

export type UploadRoute = "resource" | "submission";
export type UploadedFile = { key: string; name: string; size: number };

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!response.ok || !json) throw new Error(json?.error ?? "The upload did not finish. Try again.");
  return json;
}

function put(url: string, file: File, onProgress: (loaded: number) => void) {
  // XMLHttpRequest, not fetch: only it reports upload progress.
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("content-type", file.type);
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error("The upload did not finish. Try again."));
    request.onerror = () => reject(new Error("The upload did not finish. Check your connection and try again."));
    request.send(file);
  });
}

export async function uploadFiles(
  route: UploadRoute,
  {
    files,
    website,
    turnstile,
    onUploadProgress,
  }: { files: File[]; website?: string; turnstile?: string; onUploadProgress?: (percent: number) => void },
): Promise<UploadedFile[]> {
  const signed = await post<{ files: { key: string; uploadUrl: string }[] }>("/api/uploads", {
    for: route,
    files: files.map((file) => ({ type: file.type, size: file.size })),
    ...(website ? { website } : {}),
    ...(turnstile ? { turnstile } : {}),
  });

  const total = files.reduce((sum, file) => sum + file.size, 0) || 1;
  const loaded = files.map(() => 0);
  const report = () => onUploadProgress?.(Math.round((loaded.reduce((a, b) => a + b, 0) / total) * 100));
  await Promise.all(
    files.map((file, index) =>
      put(signed.files[index].uploadUrl, file, (bytes) => {
        loaded[index] = bytes;
        report();
      }),
    ),
  );

  const done = await post<{ files: UploadedFile[] }>("/api/uploads/complete", {
    for: route,
    files: signed.files.map((item, index) => ({ key: item.key, name: files[index].name })),
  });
  return done.files;
}

/** uploadFiles with an isUploading flag, for a form. */
export function useUpload(
  route: UploadRoute,
  { onUploadProgress }: { onUploadProgress?: (percent: number) => void } = {},
) {
  const [isUploading, setUploading] = useState(false);
  const startUpload = useCallback(
    async (files: File[], input?: { website?: string; turnstile?: string }) => {
      setUploading(true);
      try {
        return await uploadFiles(route, { files, ...input, onUploadProgress });
      } finally {
        setUploading(false);
      }
    },
    [route, onUploadProgress],
  );
  return { startUpload, isUploading };
}
