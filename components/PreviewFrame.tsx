
import React, { useEffect, useRef } from 'react';

interface PreviewFrameProps {
  code: string;
  className?: string;
}

export const PreviewFrame: React.FC<PreviewFrameProps> = ({ code, className }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!iframeRef.current) return;

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="https://cdn.tailwindcss.com"></script>
        <script src="https://unpkg.com/react@18/umd/react.development.js" crossorigin></script>
        <script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js" crossorigin></script>
        <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
        <style>
          html, body { 
            margin: 0; 
            padding: 0; 
            width: 100%; 
            height: 100%; 
            background-color: transparent;
            scroll-behavior: smooth; 
          }
          /* Custom Scrollbar for iframe content */
          ::-webkit-scrollbar { width: 8px; height: 8px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
          ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        </style>
      </head>
      <body>
        <div id="root"></div>
        <script type="text/babel">
          const { useState, useEffect, useRef, useMemo, useCallback } = React;
          
          class ErrorBoundary extends React.Component {
            constructor(props) {
              super(props);
              this.state = { hasError: false, error: null };
            }
            static getDerivedStateFromError(error) {
              return { hasError: true, error };
            }
            render() {
              if (this.state.hasError) {
                return (
                  <div className="p-4 text-red-500 bg-red-50 rounded border border-red-200 font-mono text-sm">
                    <strong>Preview Error:</strong><br/>
                    {this.state.error.toString()}
                  </div>
                );
              }
              return this.props.children;
            }
          }

          try {
            ${code}

            const root = ReactDOM.createRoot(document.getElementById('root'));
            if (typeof InteractiveOverlay !== 'undefined') {
              root.render(<ErrorBoundary><InteractiveOverlay /></ErrorBoundary>);
            } else if (typeof App !== 'undefined') {
              root.render(<ErrorBoundary><App /></ErrorBoundary>);
            } else {
               root.render(<div className="text-amber-500 p-4">Component 'InteractiveOverlay' or 'App' not found in generated code.</div>);
            }
          } catch (err) {
            const root = ReactDOM.createRoot(document.getElementById('root'));
            root.render(
              <div className="p-4 text-red-500 bg-red-50 rounded border border-red-200 font-mono text-sm">
                <strong>Runtime Error:</strong><br/>
                {err.toString()}
              </div>
            );
          }
        </script>
      </body>
      </html>
    `;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    iframeRef.current.src = url;

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [code]);

  return (
    <iframe
      ref={iframeRef}
      className={`w-full h-full bg-white ${className}`}
      title="Live Preview"
      sandbox="allow-scripts allow-same-origin"
    />
  );
};
