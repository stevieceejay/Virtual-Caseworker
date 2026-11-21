export async function saveBlobAndRecord<T>(operations: {
  upload: () => Promise<unknown>;
  createRecord: () => Promise<T>;
  removeUpload: () => Promise<unknown>;
  cleanupRetryDelayMs?: number;
}): Promise<T> {
  async function cleanupAfter(failure: unknown): Promise<void> {
    let cleanupError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await operations.removeUpload();
        return;
      } catch (error) {
        cleanupError = error;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, (operations.cleanupRetryDelayMs ?? 100) * (attempt + 1)));
        }
      }
    }
    throw new AggregateError(
      [failure, cleanupError],
      'Document save and uploaded file cleanup both failed.',
    );
  }

  try {
    await operations.upload();
  } catch (uploadError) {
    // An upload response can fail after the file reached Blob. The path is unique to this request.
    await cleanupAfter(uploadError);
    throw uploadError;
  }
  try {
    return await operations.createRecord();
  } catch (writeError) {
    await cleanupAfter(writeError);
    throw writeError;
  }
}
