"use client";

import React, { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { X, Download, Printer, QrCode } from "lucide-react";

interface QrLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  code: string;
  name: string;
  subtitle?: string;
}

export default function QrLabelModal({
  isOpen,
  onClose,
  code,
  name,
  subtitle,
}: QrLabelModalProps) {
  const qrCanvasWrapperRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !code) return null;

  const handleDownloadPng = () => {
    const sourceCanvas = qrCanvasWrapperRef.current?.querySelector("canvas");
    if (!sourceCanvas) return;

    // Compose a crisp, print-ready PNG sticker with label text
    const width = 420;
    const height = 520;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // White sticker background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    // Subtle border
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, width - 16, height - 16);

    // Subtitle / Type tag
    ctx.fillStyle = "#FF65C5";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText((subtitle || "SIDAMOY").toUpperCase(), width / 2, 46);

    // QR Code image
    const qrSize = 280;
    ctx.drawImage(sourceCanvas, (width - qrSize) / 2, 66, qrSize, qrSize);

    // Item name (wrap if long)
    ctx.fillStyle = "#1f2937";
    ctx.font = "bold 24px sans-serif";
    const maxLineWidth = width - 48;
    const words = name.split(" ");
    const lines: string[] = [];
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxLineWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);

    const visibleLines = lines.slice(0, 2);
    visibleLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, 386 + idx * 30);
    });

    // Barcode text
    ctx.fillStyle = "#4b5563";
    ctx.font = "bold 26px monospace";
    ctx.fillText(code, width / 2, visibleLines.length > 1 ? 468 : 444);

    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${code}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    document.body.classList.add("printing-qr-label");
    const cleanup = () => {
      document.body.classList.remove("printing-qr-label");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    // Fallback cleanup in case afterprint doesn't fire on some browsers
    setTimeout(() => {
      document.body.classList.remove("printing-qr-label");
    }, 1000);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
            <QrCode size={18} className="text-primary" /> Label QR Code
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-red-500 p-1 rounded-lg transition-colors"
            aria-label="Tutup modal QR"
          >
            <X size={20} />
          </button>
        </div>

        {/* Printable Sticker Preview */}
        <div className="p-6 flex flex-col items-center">
          <div className="qr-print-area w-full flex justify-center">
            <div className="qr-sticker-card bg-white border-2 border-dashed border-gray-200 rounded-2xl p-5 flex flex-col items-center text-center w-full max-w-[260px]">
              {subtitle && (
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary bg-primary/10 px-2.5 py-0.5 rounded-full mb-3">
                  {subtitle}
                </span>
              )}
              <div ref={qrCanvasWrapperRef} className="bg-white p-2 rounded-xl">
                <QRCodeCanvas
                  value={code}
                  size={180}
                  level="H"
                  includeMargin={true}
                />
              </div>
              <p className="mt-3 text-base font-bold text-gray-800 leading-snug break-words w-full">
                {name}
              </p>
              <p className="mt-1 text-sm font-mono font-bold text-gray-600 tracking-wider">
                {code}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-gray-400 text-center mt-4">
            Download PNG untuk percetakan stiker atau tekan Print Label untuk cetak langsung ukuran stiker kecil.
          </p>
        </div>

        {/* Actions */}
        <div className="px-6 pb-6 flex gap-3">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex-1 py-3 px-4 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-primary/20 transition-transform active:scale-95"
          >
            <Download size={16} /> Download PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-3 px-4 bg-gray-800 hover:bg-gray-900 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-transform active:scale-95"
          >
            <Printer size={16} /> Print Label
          </button>
        </div>
      </div>
    </div>
  );
}
