import React, { useEffect, useRef, useState } from 'react';
import { FileWarning, Loader2 } from 'lucide-react';
import { getPdfDocument } from '../../lib/pdfEngine.js';

export default function PdfStage({ content, pageNumber, fitMode, zoom, invert, onPageCount }) {
  const [doc, setDoc] = useState(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const docRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const loaded = await getPdfDocument(content.source);
        if (cancelled) {
          await loaded.destroy();
          return;
        }
        docRef.current = loaded;
        setDoc(loaded);
        onPageCount?.(loaded.numPages);
      } catch (loadError) {
        console.error(loadError);
        if (!cancelled) setError(loadError?.message || 'PDF 加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel?.();
      docRef.current?.destroy?.();
      docRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width > 0 && height > 0) {
        setSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!doc || !size.width || !size.height) return undefined;
    let cancelled = false;
    const timers = [];
    renderTaskRef.current?.cancel?.();
    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const availWidth = Math.max(120, Math.min(size.width - 56, 900));
        const availHeight = Math.max(120, size.height - 44);
        const fitScale =
          fitMode === 'width'
            ? availWidth / base.width
            : Math.min(availWidth / base.width, availHeight / base.height);
        const scale = Math.max(0.05, fitScale * zoom);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext('2d', { alpha: false });
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        const task = page.render({
          canvasContext: context,
          viewport,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (renderError) {
        if (renderError?.name !== 'RenderingCancelledException') {
          console.error(renderError);
          if (!cancelled) setError(renderError?.message || '页面渲染失败');
        }
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      renderTaskRef.current?.cancel?.();
    };
  }, [doc, pageNumber, size, fitMode, zoom]);

  if (error) {
    return (
      <div className="fixed-stage-empty">
        <FileWarning size={28} />
        <h3>无法显示 PDF</h3>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="pdf-stage" ref={containerRef}>
      {loading && !doc ? (
        <div className="fixed-stage-empty">
          <Loader2 size={24} className="spin" />
          <p>正在准备 PDF 页面…</p>
        </div>
      ) : null}
      <div className={`pdf-canvas-wrap ${invert ? 'is-inverted' : ''}`}>
        <canvas ref={canvasRef} className="pdf-canvas" />
      </div>
    </div>
  );
}
