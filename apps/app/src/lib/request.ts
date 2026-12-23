const readChunks = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
  chunks: Uint8Array[],
  total: number
): Promise<{ chunks: Uint8Array[]; total: number } | { tooLarge: true }> => {
  const { done, value } = await reader.read();
  if (done) {
    return { chunks, total };
  }
  const nextTotal = total + value.byteLength;
  if (nextTotal > maxBytes) {
    await reader.cancel();
    return { tooLarge: true };
  }
  chunks.push(value);
  return await readChunks(reader, maxBytes, chunks, nextTotal);
};

/** Read the request body up to `maxBytes` so chunked requests cannot OOM. */
export const readBoundedText = async (
  req: Request,
  maxBytes: number
): Promise<{ text: string } | { tooLarge: true }> => {
  if (req.body === null) {
    return { text: "" };
  }
  const result = await readChunks(req.body.getReader(), maxBytes, [], 0);
  if ("tooLarge" in result) {
    return result;
  }
  const combined = new Uint8Array(result.total);
  let offset = 0;
  for (const chunk of result.chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(combined) };
};

/** The caller's IP, used as the rate-limit key. */
export const resolveClientIp = (req: Request): string => {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp !== undefined && realIp.length > 0) {
    return realIp;
  }
  const forwarded = req.headers.get("x-forwarded-for");
  const firstHop = forwarded?.split(",")[0]?.trim();
  return firstHop !== undefined && firstHop.length > 0 ? firstHop : "anonymous";
};
