import React from 'react';
import { Image as ImageIcon } from 'lucide-react';

export default function ComicStage({ images, pageNumber, fitMode, zoom }) {
  const src = images[pageNumber - 1];
  if (!src) {
    return (
      <div className="fixed-stage-empty">
        <ImageIcon size={28} />
        <p>这一页没有图像</p>
      </div>
    );
  }
  return (
    <div className="comic-stage">
      <img
        key={pageNumber}
        src={src}
        alt={`第 ${pageNumber} 页`}
        className={`comic-page comic-page--${fitMode}`}
        style={{ '--comic-zoom': zoom }}
        draggable="false"
      />
    </div>
  );
}
