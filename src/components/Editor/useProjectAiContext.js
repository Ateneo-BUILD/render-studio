import { useEffect, useMemo, useState } from 'react';
import useStore from '../../store/index.js';
import { readFile } from '../../api.js';

export function useProjectAiContext(fileId, enabled) {
  const openFiles = useStore(s => s.openFiles);
  const projectFiles = useStore(s => s.projectFiles);

  const file = openFiles.find(entry => entry.id === fileId) ?? null;
  const siblingNames = useMemo(() => (
    projectFiles
      .map(entry => entry.name)
      .filter(name => name && name !== file?.name)
  ), [projectFiles, file?.name]);

  const [extraContext, setExtraContext] = useState([]);

  useEffect(() => {
    if (!enabled || !file?.projectId || siblingNames.length === 0) {
      setExtraContext([]);
      return;
    }

    let cancelled = false;

    (async () => {
      const blocks = [];

      for (const name of siblingNames) {
        try {
          const openFile = openFiles.find(entry => entry.projectId === file.projectId && entry.name === name);
          const content = openFile?.content ?? (await readFile(file.projectId, name)).content;
          const trimmed = String(content ?? '').trim();
          if (!trimmed) continue;
          blocks.push(`${name}\n${trimmed}`);
        } catch {
          // Skip unreadable files so AI context never blocks the panel.
        }
      }

      if (cancelled || blocks.length === 0) {
        if (!cancelled) setExtraContext([]);
        return;
      }

      setExtraContext([{
        label: 'Other project files for reference',
        content: blocks.join('\n\n---\n\n'),
      }]);
    })();

    return () => { cancelled = true; };
  }, [enabled, file?.projectId, siblingNames, openFiles, file?.name]);

  return extraContext;
}
