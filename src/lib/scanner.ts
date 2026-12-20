// Camera barcode scanning with zxing-wasm (works in iOS Safari, where BarcodeDetector is missing).
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

let prepared = false;
function prepare() {
  if (prepared) return;
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
  prepared = true;
}

export type ScanMode = 'barcode' | 'qr';

export interface Scanner {
  stop(): void;
}

export async function startScanner(video: HTMLVideoElement, mode: ScanMode, onResult: (text: string) => void): Promise<Scanner> {
  prepare();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no_camera');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  video.muted = true;
  await video.play();

  const opts: ReaderOptions = {
    formats: mode === 'qr' ? ['QRCode'] : ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'],
    tryHarder: true,
    tryRotate: mode === 'qr',
    maxNumberOfSymbols: 1
  };
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let stopped = false;
  let lastText = '';
  let hits = 0;

  async function tick() {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth) {
      // centre crop: barcodes sit in the middle band; smaller image = faster decode
      const vw = video.videoWidth, vh = video.videoHeight;
      const cw = mode === 'qr' ? Math.min(vw, vh) : Math.round(vw * 0.9);
      const ch = mode === 'qr' ? cw : Math.round(Math.min(vh, vw * 0.5));
      const sx = (vw - cw) / 2, sy = (vh - ch) / 2;
      const scale = Math.min(1, 960 / cw);
      canvas.width = Math.round(cw * scale);
      canvas.height = Math.round(ch * scale);
      ctx.drawImage(video, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
      try {
        const res = await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), opts);
        const hit = res.find((r) => r.isValid && r.text);
        if (hit) {
          // require two identical reads in a row for 1D codes, to avoid misreads
          hits = hit.text === lastText ? hits + 1 : 1;
          lastText = hit.text;
          if (mode === 'qr' || hits >= 2) {
            stopped = true;
            onResult(hit.text);
            return;
          }
        }
      } catch {
        /* keep trying */
      }
    }
    setTimeout(tick, 120);
  }
  tick();

  return {
    stop() {
      stopped = true;
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }
  };
}
