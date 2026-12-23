export interface EncodedPaymentProof {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string; // without data: prefix, max 180_000 chars for Firestore 220KB rule
  previewDataUrl?: string;
}

const MAX_BASE64_CHARS = 180_000;

export async function processPaymentProofFile(file: File): Promise<EncodedPaymentProof> {
  const mimeType = file.type || 'application/octet-stream';
  const isImage = mimeType.startsWith('image/');
  const isPdf = mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isImage && !isPdf) {
    throw new Error('Envie uma imagem (JPG/PNG/WEBP) ou um arquivo PDF como comprovativo.');
  }

  if (isPdf) {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('O PDF deve ter no máximo 5 MB.');
    }
    const base64 = await readFileAsBase64(file);
    if (base64.length <= MAX_BASE64_CHARS) {
      return {
        fileName: file.name,
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        base64Data: base64,
      };
    }
    // PDF larger than Firestore 220KB field limit: record metadata & summary note safely
    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      base64Data: '',
    };
  }

  // Image: compress/resize on offscreen HTMLCanvas until <= 720px max side and <= 180_000 base64 chars
  const dataUrl = await compressImageToDataUrl(file);
  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  if (base64Data.length > MAX_BASE64_CHARS) {
    throw new Error('Não foi possível comprimir a imagem abaixo de 220 KB. Tente outra foto.');
  }

  return {
    fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: Math.round((base64Data.length * 3) / 4),
    base64Data,
    previewDataUrl: dataUrl,
  };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível no navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const qualities = [0.8, 0.65, 0.5, 0.35, 0.25];
        for (const q of qualities) {
          const out = canvas.toDataURL('image/jpeg', q);
          const b64Len = out.length - (out.indexOf(',') + 1);
          if (b64Len <= MAX_BASE64_CHARS) {
            resolve(out);
            return;
          }
        }
        // Final smaller pass
        canvas.width = Math.max(1, Math.round(canvas.width * 0.65));
        canvas.height = Math.max(1, Math.round(canvas.height * 0.65));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.45));
      };
      img.onerror = () => reject(new Error('Imagem inválida ou corrompida.'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.readAsDataURL(file);
  });
}
