"use client";

import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { X, Camera, Keyboard, AlertCircle } from "lucide-react";

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  title?: string;
  hint?: string;
}

export default function QrScannerModal({
  isOpen,
  onClose,
  onScan,
  title = "Scan QR Code",
  hint = "Arahkan kamera ke stiker QR (PRD-xxx atau BBK-xxx)",
}: QrScannerModalProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ text: string; time: number }>({ text: "", time: 0 });
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [manualCode, setManualCode] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  const readerId = "sidamoy-qr-scanner-region";

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setErrorMsg("");
    setIsStarting(true);

    const startScanner = async () => {
      try {
        const html5QrCode = new Html5Qrcode(readerId);
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
          },
          (decodedText) => {
            const now = Date.now();
            const trimmed = decodedText.trim();
            if (!trimmed) return;
            // Cooldown to avoid spamming duplicate batch entries from the same frame
            if (
              lastScannedRef.current.text === trimmed &&
              now - lastScannedRef.current.time < 1500
            ) {
              return;
            }
            lastScannedRef.current = { text: trimmed, time: now };
            onScan(trimmed);
          },
          () => {
            // Ignore per-frame scan miss errors
          }
        );

        if (isMounted) setIsStarting(false);
      } catch (err: any) {
        if (!isMounted) return;
        setIsStarting(false);
        setErrorMsg(
          err?.message?.includes("Permission") || err?.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan input kode manual di bawah."
            : "Kamera tidak tersedia di perangkat ini. Anda tetap dapat memasukkan kode barcode secara manual di bawah."
        );
      }
    };

    const timer = setTimeout(startScanner, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        if (instance.isScanning) {
          instance
            .stop()
            .then(() => instance.clear())
            .catch(() => {});
        } else {
          try {
            instance.clear();
          } catch {
            // Ignore clear error
          }
        }
      }
    };
  }, [isOpen, onScan]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim().toUpperCase();
    if (!trimmed) return;
    onScan(trimmed);
    setManualCode("");
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
            <Camera size={18} className="text-primary" /> {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-red-500 p-1 rounded-lg transition-colors"
            aria-label="Tutup scanner"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500 text-center font-medium">{hint}</p>

          <div className="relative bg-gray-900 rounded-2xl overflow-hidden min-h-[260px] flex items-center justify-center">
            <div id={readerId} className="w-full" />
            {isStarting && !errorMsg && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 text-xs gap-2 bg-gray-900">
                <div className="animate-spin rounded-full h-7 w-7 border-t-2 border-b-2 border-primary" />
                Membuka kamera...
              </div>
            )}
            {errorMsg && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gray-900/95 text-white gap-2">
                <AlertCircle size={28} className="text-amber-400" />
                <p className="text-xs leading-relaxed text-gray-200">{errorMsg}</p>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-gray-100">
            <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Keyboard size={14} className="text-primary" /> Input Kode Manual
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Contoh: PRD-001 atau BBK-001"
                className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono font-bold uppercase focus:ring-2 focus:ring-primary/40 outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-sm font-bold transition-transform active:scale-95"
              >
                Cari
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
