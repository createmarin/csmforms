import { ExternalLink } from 'lucide-react';
import { PRIVACY_URL, TERMS_URL } from '../types/forms';

export function Footer() {
  return (
    <div className="mt-auto">
      <div className="border-t border-[#dceaf2] bg-white/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#536878]">
          <a
            href={TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#0e7fa8] transition-colors whitespace-nowrap"
          >
            利用規約
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
          <span aria-hidden="true" className="text-[#c7e6f2]">
            ·
          </span>
          <a
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#0e7fa8] transition-colors whitespace-nowrap"
          >
            プライバシーポリシー
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
        </div>
      </div>
      <csmarin-footer></csmarin-footer>
    </div>
  );
}
