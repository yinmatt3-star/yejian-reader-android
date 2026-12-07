import React from 'react';
import { UploadCloud } from 'lucide-react';

export default function DropOverlay({ active }) {
  if (!active) return null;
  return (
    <div className="drop-overlay">
      <div className="drop-card">
        <div className="drop-icon">
          <UploadCloud size={30} strokeWidth={1.6} />
        </div>
        <h3>松手，把书放到书架上</h3>
        <p>支持 EPUB · PDF · TXT · Markdown · HTML · DOCX · FB2 · CBZ · MOBI · AZW3</p>
      </div>
    </div>
  );
}
