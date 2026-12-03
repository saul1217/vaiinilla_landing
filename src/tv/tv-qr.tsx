import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

export function TvQrCode({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(value, {
      width: 512,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#1D1E1C', light: '#FFFFFF' },
    }).then(
      (url) => {
        if (alive) setSrc(url);
      },
      () => {
        if (alive) setSrc(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [value]);

  if (!src) {
    return <div className="tv-qr__placeholder" role="img" aria-label={label} />;
  }

  return <img src={src} alt={label} className="tv-qr__img" />;
}
