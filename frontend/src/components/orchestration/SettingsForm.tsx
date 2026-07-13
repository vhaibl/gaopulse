'use client';

import React, { useState } from 'react';
import type { OrchestrationSetting } from '@gaopulse/shared';
import './SettingsForm.css';

export interface SettingsFormProps {
  settings: OrchestrationSetting[];
  onUpdate: (key: string, value: Record<string, any>) => void;
  isUpdating: boolean;
}

interface EditingState {
  key: string;
  value: string;
}

export default function SettingsForm({ settings, onUpdate, isUpdating }: SettingsFormProps) {
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Group settings by category
  const groupedSettings = settings.reduce((acc, setting) => {
    const category = setting.category || 'general';
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(setting);
    return acc;
  }, {} as Record<string, OrchestrationSetting[]>);

  const handleEdit = (setting: OrchestrationSetting) => {
    setEditing({
      key: setting.key,
      value: JSON.stringify(setting.value, null, 2),
    });
    setParseError(null);
  };

  const handleCancel = () => {
    setEditing(null);
    setParseError(null);
  };

  const handleSave = () => {
    if (!editing) return;

    try {
      const parsedValue = JSON.parse(editing.value);
      onUpdate(editing.key, parsedValue);
      setEditing(null);
      setParseError(null);
    } catch (err) {
      setParseError('Invalid JSON format. Please check your syntax.');
    }
  };

  const handleValueChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!editing) return;
    setEditing({ ...editing, value: e.target.value });
    setParseError(null);
  };

  const formatCategoryName = (category: string): string => {
    return category.charAt(0).toUpperCase() + category.slice(1);
  };

  return (
    <div className="settings-form">
      {Object.entries(groupedSettings).map(([category, categorySettings]) => (
        <div key={category} className="settings-category">
          <h2 className="category-title">{formatCategoryName(category)}</h2>
          <div className="settings-grid">
            {categorySettings.map((setting) => {
              const isEditing = editing?.key === setting.key;

              return (
                <div key={setting.id} className="setting-card">
                  <div className="setting-header">
                    <h3 className="setting-key">{setting.key}</h3>
                    {!isEditing && (
                      <button
                        className="edit-button"
                        onClick={() => handleEdit(setting)}
                        disabled={isUpdating}
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {setting.description && (
                    <p className="setting-description">{setting.description}</p>
                  )}

                  {isEditing ? (
                    <div className="setting-edit">
                      <textarea
                        className="value-textarea"
                        value={editing.value}
                        onChange={handleValueChange}
                        disabled={isUpdating}
                        rows={6}
                        spellCheck={false}
                      />
                      {parseError && (
                        <div className="parse-error">{parseError}</div>
                      )}
                      <div className="edit-actions">
                        <button
                          className="cancel-button"
                          onClick={handleCancel}
                          disabled={isUpdating}
                        >
                          Cancel
                        </button>
                        <button
                          className="save-button"
                          onClick={handleSave}
                          disabled={isUpdating}
                        >
                          {isUpdating ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <pre className="setting-value">
                      <code>{JSON.stringify(setting.value, null, 2)}</code>
                    </pre>
                  )}

                  <div className="setting-meta">
                    <span className="updated-at">
                      Updated: {new Date(setting.updated_at).toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
