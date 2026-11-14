import React, { useMemo } from 'react';
import { renderLatexToHtml, renderRichContentToHtml } from '../../utils/mathUtils';

interface MathFormulaProps {
  tex: string;
  displayMode?: boolean;
  className?: string;
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  tex,
  displayMode = false,
  className = '',
}) => {
  const html = useMemo(() => renderLatexToHtml(tex, displayMode), [tex, displayMode]);
  return (
    <span
      className={`pls-math-display ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

interface MathTextProps {
  content: string;
  className?: string;
  inline?: boolean;
}

export const MathText: React.FC<MathTextProps> = ({
  content,
  className = '',
  inline = false,
}) => {
  const html = useMemo(() => renderRichContentToHtml(content), [content]);
  if (inline) {
    return (
      <span
        className={`pls-rich-content inline ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <div
      className={`pls-rich-content ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
