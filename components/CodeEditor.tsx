import React from 'react';

interface CodeEditorProps {
  code: string;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ code }) => {
  return (
    <div className="w-full h-full overflow-hidden bg-slate-900 text-slate-100 font-mono text-xs md:text-sm rounded-lg border border-slate-700 relative group">
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button 
          onClick={() => navigator.clipboard.writeText(code)}
          className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1 rounded text-xs"
        >
          Copy
        </button>
      </div>
      <pre className="w-full h-full p-4 overflow-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
};
