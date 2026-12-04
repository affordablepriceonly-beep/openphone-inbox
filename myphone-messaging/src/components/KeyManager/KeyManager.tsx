import { useEffect, useState } from 'react';

export type KeySelection = { type: 'env'; id: string } | { type: 'custom'; key: string } | null;

const CUSTOM_KEYS_STORAGE_KEY = 'quo-custom-keys';

const ENV_KEYS: { id: string; label: string }[] = [
  { id: 'key-1', label: 'Key 1' },
  { id: 'key-2', label: 'Key 2' },
  { id: 'key-3', label: 'Key 3' },
];

export function KeyManager({
  onChange,
  initialSelection,
}: {
  onChange: (selection: KeySelection) => void;
  initialSelection: KeySelection;
}) {
  const [customKeys, setCustomKeys] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newKeyId, setNewKeyId] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');

  useEffect(() => {
    try {
      const stored = localStorage.getItem(CUSTOM_KEYS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          setCustomKeys(parsed);
        }
      }
    } catch {
      // ignore corrupt storage
    }

    // Initialize selection from env keys or custom keys or localStorage
    if (initialSelection) {
      if (initialSelection.type === 'custom') {
        const id = Object.keys(customKeys).find(
          (k) => customKeys[k] === initialSelection.key,
        );
        setSelectedId(id ?? null);
      } else {
        setSelectedId(initialSelection.id);
      }
      onChange(initialSelection);
    } else {
      const saved = localStorage.getItem('quo-selected-key');
      if (saved) {
        setSelectedId(saved);
        const envKey = ENV_KEYS.find((k) => k.id === saved);
        if (envKey) {
          onChange({ type: 'env', id: saved });
        } else if (customKeys[saved]) {
          onChange({ type: 'custom', key: customKeys[saved] });
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelect = (id: string) => {
    const envKey = ENV_KEYS.find((k) => k.id === id);
    if (envKey) {
      setSelectedId(id);
      localStorage.setItem('quo-selected-key', id);
      onChange({ type: 'env', id });
      return;
    }
    if (customKeys[id]) {
      setSelectedId(id);
      localStorage.setItem('quo-selected-key', `custom-${customKeys[id].slice(-8)}`);
      onChange({ type: 'custom', key: customKeys[id] });
    }
  };

  const handleAdd = () => {
    if (!newKeyId.trim() || !newKeyValue.trim()) return;
    const id = `custom-${newKeyId.trim()}`;
    const updated = { ...customKeys, [id]: newKeyValue.trim() };
    setCustomKeys(updated);
    localStorage.setItem(CUSTOM_KEYS_STORAGE_KEY, JSON.stringify(updated));
    setSelectedId(id);
    localStorage.setItem('quo-selected-key', id);
    onChange({ type: 'custom', key: newKeyValue.trim() });
    setShowAdd(false);
    setNewKeyId('');
    setNewKeyValue('');
  };

  const handleDelete = (id: string) => {
    if (!id.startsWith('custom-')) return; // cannot delete env keys from UI
    const updated = { ...customKeys };
    delete updated[id];
    setCustomKeys(updated);
    localStorage.setItem(CUSTOM_KEYS_STORAGE_KEY, JSON.stringify(updated));
    if (selectedId === id) {
      setSelectedId(null);
      localStorage.removeItem('quo-selected-key');
      onChange(null);
    }
  };

  return (
    <div className="key-manager">
      <h3>Dragon Phone API Keys</h3>

      <div className="key-manager__select">
        <label>Active key</label>
        <select value={selectedId ?? ''} onChange={(e) => handleSelect(e.target.value)}>
          <option value="">Select a key…</option>
          {ENV_KEYS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label} (configured)
            </option>
          ))}
          {Object.entries(customKeys).map(([id, key]) => (
            <option key={id} value={id}>
              {id} {key.length > 4 ? `·…${key.slice(-4)}` : ''}
            </option>
          ))}
        </select>
        {selectedId && (
          <button
            type="button"
            onClick={() => handleDelete(selectedId)}
            className="key-manager__delete"
          >
            Delete
          </button>
        )}
      </div>

      <div className="key-manager__add">
        <button type="button" onClick={() => setShowAdd(true)} className="key-manager__add-btn">
          + Add key
        </button>
        {showAdd && (
          <div className="key-manager__add-form">
            <input
              id="key-id"
              type="text"
              placeholder="Key name (e.g. production)"
              value={newKeyId}
              onChange={(e) => setNewKeyId(e.target.value)}
              maxLength={40}
            />
            <input
              id="key-value"
              type="password"
              placeholder="Dragon Phone API key"
              value={newKeyValue}
              onChange={(e) => setNewKeyValue(e.target.value)}
              maxLength={4096}
            />
            <div className="key-manager__add-actions">
              <button
                type="button"
                onClick={handleAdd}
                disabled={!newKeyId.trim() || !newKeyValue.trim()}
              >
                Save
              </button>
              <button type="button" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedId && (
        <p className="key-manager__hint">
          Using: {selectedId} · Change anytime from the dropdown above.
        </p>
      )}
      <p className="key-manager__security">
        Custom keys are saved in your browser (localStorage). Configured keys (Key 1–3) are stored
        server-side as secrets.
      </p>
    </div>
  );
}
