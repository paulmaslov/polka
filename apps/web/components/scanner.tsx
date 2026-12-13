import { useEffect, useRef } from "react";
export function Scanner({
  found,
  fail,
}: {
  found: (isbn: string) => void;
  fail: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stopped = false,
      controls: { stop: () => void } | undefined;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        const [
          { BrowserMultiFormatReader },
          { BarcodeFormat, DecodeHintType },
        ] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (stopped) return;
        const reader = new BrowserMultiFormatReader(
          new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]]]),
        );
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          video.current!,
          (result, _, control) => {
            if (result && !stopped) {
              stopped = true;
              control.stop();
              found(result.getText());
            }
          },
        );
        if (stopped) controls.stop();
      } catch {
        if (!stopped) fail();
      }
    }
    start();
    return () => {
      stopped = true;
      controls?.stop();
    };
  }, []);
  return (
    <div className="scan">
      <video playsInline muted ref={video} />
      <span>Наведите камеру на штрихкод книги</span>
    </div>
  );
}
