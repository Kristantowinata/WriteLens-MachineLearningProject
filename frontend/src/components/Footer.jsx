import React from 'react';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-mark" style={{ width: 18, height: 18 }} />
          <span>WriteLens</span>
        </div>
        <span>v0.1</span>
      </div>
    </footer>
  );
}
