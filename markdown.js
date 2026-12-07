/* ==========================================================================
   Markdown + GFM Table + KaTeX (with Offline Math Fallback) Renderer
   ========================================================================== */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const SYMBOL_MAP = [
    [/\\varepsilon\b/g, 'ε'],
    [/\\epsilon\b/g, 'ε'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\lambda\b/g, 'λ'],
    [/\\sigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\omega\b/g, 'ω'],
    [/\\Rightarrow\b/g, '⇒'],
    [/\\rightarrow\b/g, '→'],
    [/\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\Leftrightarrow\b/g, '⇔'],
    [/\\models\b/g, '⊨'],
    [/\\vdash\b/g, '⊢'],
    [/\\cdot\b/g, '·'],
    [/\\times\b/g, '×'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\subseteq\b/g, '⊆'],
    [/\\subset\b/g, '⊂'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\emptyset\b/g, '∅'],
    [/\\varnothing\b/g, '∅'],
    [/\\le\b/g, '≤'],
    [/\\ge\b/g, '≥'],
    [/\\ne\b/g, '≠'],
    [/\\neq\b/g, '≠'],
    [/\\infty\b/g, '∞'],
    [/\\land\b/g, '∧'],
    [/\\lor\b/g, '∨'],
    [/\\neg\b/g, '¬'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\ldots\b/g, '…'],
    [/\\cdots\b/g, '⋯'],
    [/\\{/g, '{'],
    [/\\}/g, '}'],
    [/\\\|/g, '|'],
    [/\\,/g, ' '],
    [/\\;/g, ' '],
    [/\\quad\b/g, '  ']
  ];

  function fallbackMathHtml(tex, displayMode) {
    let s = escapeHtml(tex.trim());
    s = s.replace(/\\text\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathrm\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathbf\{([^}]*)\}/g, '<strong>$1</strong>');
    s = s.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)');
    for (const [re, rep] of SYMBOL_MAP) {
      s = s.replace(re, rep);
    }
    s = s.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
    s = s.replace(/\^([A-Za-z0-9*+])/g, '<sup>$1</sup>');
    s = s.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
    s = s.replace(/_([A-Za-z0-9])/g, '<sub>$1</sub>');
    if (displayMode) {
      return '<div class="math-display math-fallback">' + s + '</div>';
    }
    return '<span class="math-fallback">' + s + '</span>';
  }

  function renderMath(tex, displayMode) {
    if (global.katex && typeof global.katex.renderToString === 'function') {
      try {
        const html = global.katex.renderToString(tex.trim(), {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false
        });
        return displayMode ? '<div class="math-display">' + html + '</div>' : html;
      } catch (_) {
        return fallbackMathHtml(tex, displayMode);
      }
    }
    return fallbackMathHtml(tex, displayMode);
  }

  function renderInline(text) {
    const tokens = [];
    const stash = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return '\u0000T' + idx + '\u0000';
    };

    // 1. Inline code
    let s = text.replace(/`([^`\n]+)`/g, (_, code) => stash('<code>' + escapeHtml(code) + '</code>'));

    // 2. Display math $$...$$ inside inline context (skip escaped \$ and \\)
    s = s.replace(/\\\\|\\\$|\$\$((?:\\.|(?!\$\$)[\s\S])+?)\$\$/g, (m, tex) =>
      tex === undefined ? m : stash(renderMath(tex, true))
    );

    // 3. Inline math $...$ (skip escaped \$ and \\ inside and outside math)
    s = s.replace(/\\\\|\\\$|\$(?!\$)((?:\\.|[^\n$\\])+?)\$/g, (m, tex) =>
      tex === undefined ? m : stash(renderMath(tex, false))
    );

    // Escape remaining HTML
    s = escapeHtml(s);

    // Bold & italic
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');

    // Restore stashed tokens
    return s.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
  }

  function isTableDivider(line) {
    const t = line.trim();
    if (!t.includes('|')) return false;
    return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(t);
  }

  function splitTableRow(line) {
    let t = line.trim();
    if (t.startsWith('|')) t = t.slice(1);
    if (t.endsWith('|')) t = t.slice(0, -1);
    // Split on unescaped pipes
    const cells = [];
    let cur = '';
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '\\' && t[i + 1] === '|') {
        cur += '|';
        i++;
      } else if (t[i] === '|') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += t[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function renderMarkdown(raw) {
    if (!raw) return '';
    const src = String(raw).replace(/\r\n/g, '\n');

    // Protect fenced code blocks and multi-line $$...$$ blocks first
    const blocks = [];
    const stashBlock = (html) => {
      const idx = blocks.length;
      blocks.push(html);
      return '\n@@BLOCK_' + idx + '@@\n';
    };

    let text = src.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      return stashBlock('<pre><code class="lang-' + escapeHtml(lang) + '">' + escapeHtml(code.replace(/\n$/, '')) + '</code></pre>');
    });

    text = text.replace(/\\\\|\\\$|\$\$\n?((?:\\.|(?!\$\$)[\s\S])+?)\n?\$\$/g, (m, tex) => {
      return tex === undefined ? m : stashBlock(renderMath(tex, true));
    });

    const lines = text.split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      const blockMatch = trimmed.match(/^@@BLOCK_(\d+)@@$/);
      if (blockMatch) {
        out.push(blocks[Number(blockMatch[1])]);
        i++;
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = Math.min(4, Math.max(3, hMatch[1].length + 1));
        out.push('<h' + level + '>' + renderInline(hMatch[2]) + '</h' + level + '>');
        i++;
        continue;
      }

      // GFM Table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        let html = '<div class="table-scroll"><table class="md-table"><thead><tr>';
        for (const h of headers) html += '<th>' + renderInline(h) + '</th>';
        html += '</tr></thead><tbody>';
        for (const r of rows) {
          html += '<tr>';
          for (let c = 0; c < headers.length; c++) {
            html += '<td>' + renderInline(r[c] || '') + '</td>';
          }
          html += '</tr>';
        }
        html += '</tbody></table></div>';
        out.push(html);
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + qLines.map(renderInline).join('<br/>') + '</blockquote>');
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i++;
        }
        out.push('<ul>' + items.map(it => '<li>' + renderInline(it) + '</li>').join('') + '</ul>');
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        out.push('<ol>' + items.map(it => '<li>' + renderInline(it) + '</li>').join('') + '</ol>');
        continue;
      }

      // Paragraph (accumulate until blank line or block start)
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^@@BLOCK_\d+@@$/.test(lines[i].trim()) &&
        !/^#{1,4}\s+/.test(lines[i].trim()) &&
        !/^[-*+]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim()) &&
        !lines[i].trim().startsWith('>') &&
        !(lines[i].includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]))
      ) {
        pLines.push(lines[i]);
        i++;
      }
      out.push('<p>' + pLines.map(renderInline).join('<br/>') + '</p>');
    }

    return out.join('\n');
  }

  global.CompilerMarkdown = {
    escapeHtml,
    renderInline,
    renderMarkdown
  };
})(window);
