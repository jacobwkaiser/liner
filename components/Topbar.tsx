'use client';

import { Bell, Menu, Mic, Plus, Search } from 'lucide-react';

type TopbarProps = {
  sectionLabel: string;
  unreadCount: number;
  onMenu: () => void;
  onOpenSearch: () => void;
  onUpload: () => void;
  onRecord: () => void;
  onOpenActivity: () => void;
};

export function Topbar({
  sectionLabel,
  unreadCount,
  onMenu,
  onOpenSearch,
  onUpload,
  onRecord,
  onOpenActivity,
}: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="icon-btn topbar-menu" onClick={onMenu} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <div className="crumbs">
          <span className="crumb-root">Maya&apos;s studio</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-here">{sectionLabel}</span>
        </div>
      </div>

      <div className="topbar-actions">
        <button type="button" className="search-trigger" onClick={onOpenSearch}>
          <Search size={16} />
          <span>Search your library</span>
          <kbd>⌘K</kbd>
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
        <button type="button" className="icon-btn bell-btn" onClick={onOpenActivity} aria-label="Open activity">
          <Bell size={18} />
          {unreadCount > 0 && <i className="bell-dot">{unreadCount > 9 ? '9+' : unreadCount}</i>}
        </button>
      </div>
    </header>
  );
}
