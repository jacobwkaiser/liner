'use client';

import { Menu, Mic, Plus, Search } from 'lucide-react';
import { memo } from 'react';

type TopbarProps = {
  sectionLabel: string;
  unreadCount?: number;
  onMenu: () => void;
  onOpenSearch: () => void;
  onUpload: () => void;
  onRecord: () => void;
  onOpenActivity?: () => void;
};

export const Topbar = memo(function Topbar({ sectionLabel, onMenu, onOpenSearch, onUpload, onRecord }: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="icon-btn topbar-menu" onClick={onMenu} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <div className="crumbs">
          <span className="crumb-here">{sectionLabel}</span>
        </div>
      </div>

      <div className="topbar-actions">
        <button type="button" className="search-trigger" onClick={onOpenSearch}>
          <Search size={16} />
          <span>Search</span>
        </button>
        <button type="button" className="icon-btn topbar-search-mobile" onClick={onOpenSearch} aria-label="Search">
          <Search size={19} />
        </button>
        <button
          type="button"
          className="btn btn-ghost topbar-record"
          onClick={onRecord}
          title="Record a voice memo"
          aria-label="Record a voice memo"
        >
          <Mic size={16} />
          <span>Record</span>
        </button>
        <button type="button" className="btn btn-primary topbar-upload" onClick={onUpload} aria-label="Upload music" title="Upload music">
          <Plus size={17} />
          <span>Upload</span>
        </button>
      </div>
    </header>
  );
});
