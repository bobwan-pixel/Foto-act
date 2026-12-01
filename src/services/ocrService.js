const { createWorker } = require('tesseract.js');

let workerPromise;
async function getWorker() {
  if (!workerPromise) workerPromise = createWorker(process.env.OCR_LANGUAGE || 'eng');
  return workerPromise;
}
async function recognize(buffer) {
  const worker = await getWorker();
  const result = await worker.recognize(buffer);
  return result.data.text || '';
}
async function shutdown() {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate();
    workerPromise = null;
  }
}
module.exports = { recognize, shutdown };
