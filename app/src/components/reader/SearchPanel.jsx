import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { stripHtml } from '../../lib/utils.js';

function Highlight({ text, query }) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const parts = [];
  let cursor = 0;
  let index = lower.indexOf(q);
  let key = 0;
  while (index !== -1 && key < 20) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(<mark key={key}>{text.slice(index, index + query.length)}</mark>);
    key += 1;
    cursor = index + query.length;
    index = lower.indexOf(q, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

export default function SearchPanel({ sections, toc, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const inputRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, []);

  const plainSections = useMemo(
    () =>
      sections.map((section) => ({
        title: section.title,
        text: stripHtml(section.html).replace(/\s+/g, ' ').trim(),
      })),
    [sections],
  );

  const results = useMemo(() => {
    const q = deferredQuery.trim();
    if (!q) return [];
    const lower = q.toLowerCase();
    const output = [];
    for (let sectionIndex = 0; sectionIndex < plainSections.length; sectionIndex += 1) {
      const section = plainSections[sectionIndex];
      const haystack = section.text.toLowerCase();
      let found = haystack.indexOf(lower);
      let hits = 0;
      while (found !== -1 && hits < 6 && output.length < 80) {
        const start = Math.max(0, found - 32);
        const end = Math.min(section.text.length, found + q.length + 54);
        output.push({
          sectionIndex,
          charIndex: found,
          title: section.title,
          snippet: `${start > 0 ? '…' : ''}${section.text.slice(start, end)}${
            end < section.text.length ? '…' : ''
          }`,
          offset: found,
        });
        hits += 1;
        found = haystack.indexOf(lower, found + q.length);
      }
    }
    return output;
  }, [deferredQuery, plainSections]);

  return (
    <div className="search-overlay" onMouseDown={onClose}>
      <div
        className="search-panel"
        role="dialog"
        aria-modal="true"
        aria-label="搜索书中内容"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="search-panel-input">
          <Search size={19} strokeWidth={1.8} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索书中的句子、人名或地点"
            aria-label="搜索书中内容"
          />
          {query ? (
            <button type="button" className="search-reset" onClick={() => setQuery('')} aria-label="清空">
              <X size={15} />
            </button>
          ) : (
            <span className="search-esc">ESC</span>
          )}
        </div>

        <div className="search-results">
          {!query.trim() ? (
            <div className="search-idle">
              <div className="search-idle-icon"><Search size={24} /></div>
              <h3>在整本书里找一段话</h3>
              <p>输入关键词，叶间会为你翻遍每一章。</p>
              {toc?.length ? (
                <div className="search-chapter-chips">
                  {toc.slice(0, 5).map((entry) => (
                    <button
                      type="button"
                      key={`${entry.sectionIndex}-${entry.title}`}
                      onClick={() => onSelect(entry.sectionIndex, 0)}
                    >
                      {entry.title}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : results.length ? (
            <>
              <div className="search-summary">
                找到 <strong>{results.length}</strong> 处相关内容
                {results.length >= 80 ? '（仅显示前 80 处）' : ''}
              </div>
              {results.map((result, index) => (
                <button
                  type="button"
                  className="search-result"
                  key={`${result.sectionIndex}-${result.charIndex}-${index}`}
                  onClick={() => onSelect(result.sectionIndex, result.charIndex)}
                >
                  <span className="search-result-head">
                    <span>{result.title}</span>
                    <span className="search-result-jump">
                      跳转
                      <ArrowUpRight size={13} />
                    </span>
                  </span>
                  <span className="search-result-snippet">
                    <Highlight text={result.snippet} query={deferredQuery.trim()} />
                  </span>
                </button>
              ))}
            </>
          ) : (
            <div className="search-idle">
              <div className="search-idle-icon"><Search size={24} /></div>
              <h3>没有找到「{query.trim()}」</h3>
              <p>试试更短的关键词，或换一个说法。</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
