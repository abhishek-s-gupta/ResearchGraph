import { useEffect, useState } from "react";
import { api } from "../api";
import type {
  CategoryColor,
  GroupRecord,
  NodeComment,
  NodeRecord,
  NodeType,
  NoteRecord,
} from "../types";

interface NodeInspectorProps {
  node: NodeRecord;
  notes: NoteRecord[];
  groups: GroupRecord[];
  readOnly?: boolean;
  onUpdated: () => Promise<void>;
  onFocusInGraph?: (nodeId: string) => void;
}

const CATEGORY_PRESETS = [
  "",
  "Core Architecture",
  "Runnable Script",
  "Hypothesis",
  "Benchmark",
  "Observation",
  "Protocol",
];

const CATEGORY_COLORS: Array<{ id: CategoryColor; dot: string; label: string }> = [
  { id: "amber", dot: "bg-warning", label: "Amber" },
  { id: "cyan", dot: "bg-tertiary", label: "Teal" },
  { id: "indigo", dot: "bg-secondary", label: "Violet" },
  { id: "emerald", dot: "bg-success", label: "Green" },
  { id: "pink", dot: "bg-error", label: "Coral" },
];

export function NodeInspector({
  node,
  notes,
  groups,
  readOnly = false,
  onUpdated,
  onFocusInGraph,
}: NodeInspectorProps) {
  const [title, setTitle] = useState(node.title);
  const [subtitle, setSubtitle] = useState(node.subtitle ?? "");
  const [summary, setSummary] = useState(node.summary ?? "");
  const [nodeType, setNodeType] = useState<NodeType>(node.node_type);
  const [category, setCategory] = useState(
    String(node.metadata_json?.category ?? "")
  );
  const [categoryColor, setCategoryColor] = useState<CategoryColor>(
    (node.metadata_json?.category_color as CategoryColor) ?? "indigo"
  );
  const [newTag, setNewTag] = useState("");
  const [newHighlight, setNewHighlight] = useState("");
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  const [newComment, setNewComment] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(node.title);
    setSubtitle(node.subtitle ?? "");
    setSummary(node.summary ?? "");
    setNodeType(node.node_type);
    setCategory(String(node.metadata_json?.category ?? ""));
    setCategoryColor(
      (node.metadata_json?.category_color as CategoryColor) ?? "indigo"
    );
  }, [node]);

  const highlights: string[] = Array.isArray(node.metadata_json?.highlights)
    ? (node.metadata_json.highlights as string[])
    : [];
  const comments: NodeComment[] = Array.isArray(node.metadata_json?.comments)
    ? (node.metadata_json.comments as NodeComment[])
    : [];
  const nodeNotes = notes.filter((n) => n.node_id === node.id);
  const groupName = groups.find((g) => g.id === node.group_id)?.title ?? "Ungrouped";

  const patchMetadata = async (patch: Record<string, unknown>) => {
    if (readOnly) return;
    setSaving(true);
    try {
      await api.updateNode(node.id, {
        metadata_json: { ...(node.metadata_json ?? {}), ...patch },
      });
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCore = async () => {
    if (readOnly || !title.trim()) return;
    setSaving(true);
    try {
      await api.updateNode(node.id, {
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        summary: summary.trim() || null,
        node_type: nodeType,
        metadata_json: {
          ...(node.metadata_json ?? {}),
          category: category.trim() || null,
          category_color: category.trim() ? categoryColor : null,
        },
      });
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim().toLowerCase();
    if (readOnly || !cleaned || node.tags.includes(cleaned)) return;
    await api.updateNode(node.id, { tags: [...node.tags, cleaned] });
    setNewTag("");
    await onUpdated();
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (readOnly) return;
    await api.updateNode(node.id, {
      tags: node.tags.filter((t) => t !== tagToRemove),
    });
    await onUpdated();
  };

  const handleAddHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newHighlight.trim();
    if (readOnly || !text) return;
    await patchMetadata({ highlights: [...highlights, text] });
    setNewHighlight("");
  };

  const handleRemoveHighlight = async (index: number) => {
    if (readOnly) return;
    await patchMetadata({
      highlights: highlights.filter((_, idx) => idx !== index),
    });
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !newNoteTitle.trim()) return;
    await api.createNote({
      workspace_id: node.workspace_id,
      node_id: node.id,
      title: newNoteTitle.trim(),
      content: newNoteContent.trim(),
      tags: node.tags,
    });
    setNewNoteTitle("");
    setNewNoteContent("");
    await onUpdated();
  };

  const handleDeleteNote = async (noteId: string) => {
    if (readOnly) return;
    await api.deleteNote(noteId);
    await onUpdated();
  };

  const handleStartEditNote = (note: NoteRecord) => {
    setEditingNoteId(note.id);
    setEditNoteTitle(note.title);
    setEditNoteContent(note.content);
  };

  const handleSaveEditNote = async (noteId: string) => {
    if (readOnly || !editNoteTitle.trim()) return;
    await api.updateNote(noteId, {
      title: editNoteTitle.trim(),
      content: editNoteContent.trim(),
    });
    setEditingNoteId(null);
    await onUpdated();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newComment.trim();
    if (readOnly || !text) return;
    const item: NodeComment = {
      id: `c-${Date.now()}`,
      author: "Researcher",
      text,
      created_at: new Date().toISOString(),
    };
    await patchMetadata({ comments: [...comments, item] });
    setNewComment("");
  };

  const handleDeleteComment = async (commentId: string) => {
    if (readOnly) return;
    await patchMetadata({
      comments: comments.filter((c) => c.id !== commentId),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-md text-on-surface-variant truncate">
          {groupName}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {saving && (
            <span className="text-[10px] font-mono text-primary">Saving...</span>
          )}
          {onFocusInGraph && (
            <button
              type="button"
              onClick={() => onFocusInGraph(node.id)}
              className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant text-[11px] font-label"
            >
              Focus
            </button>
          )}
        </div>
      </div>

      {/* Core Metadata */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2.5">
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            Title
          </span>
          <input
            type="text"
            disabled={readOnly}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Type
            </span>
            <select
              disabled={readOnly}
              value={nodeType}
              onChange={(e) => setNodeType(e.target.value as NodeType)}
              className="h-8 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="paper">Paper</option>
              <option value="dataset">Dataset</option>
              <option value="code">Code</option>
              <option value="question">Question</option>
              <option value="result">Result</option>
              <option value="failure">Failure</option>
              <option value="fix">Fix</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Subtitle
            </span>
            <input
              type="text"
              disabled={readOnly}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            Summary
          </span>
          <textarea
            rows={2}
            disabled={readOnly}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="p-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary resize-none disabled:opacity-60"
          />
        </label>

        {/* Custom Category */}
        <div className="flex flex-col gap-1.5 pt-1 border-t border-outline-variant">
          <span className="font-label text-label-md text-on-surface-variant">
            Custom category (canvas style)
          </span>
          <div className="flex gap-1.5">
            <input
              type="text"
              list="category-presets"
              disabled={readOnly}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Hypothesis, Benchmark..."
              className="flex-1 h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary disabled:opacity-60"
            />
            <datalist id="category-presets">
              {CATEGORY_PRESETS.filter(Boolean).map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-on-surface-variant">Accent:</span>
            {CATEGORY_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={readOnly}
                title={c.label}
                onClick={() => setCategoryColor(c.id)}
                className={`w-4 h-4 rounded-full ${c.dot} ${
                  categoryColor === c.id ? "ring-2 ring-on-surface ring-offset-1 ring-offset-surface" : "opacity-60 hover:opacity-100"
                }`}
              />
            ))}
          </div>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={handleSaveCore}
            className="h-8 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-lg hover:bg-primary/25 transition-colors"
          >
            Save node changes
          </button>
        )}
      </section>

      {/* Tags */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
        <h3 className="font-label text-label-lg text-on-surface">Tags</h3>
        <div className="flex flex-wrap gap-1.5">
          {node.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md"
            >
              #{tag}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="hover:text-on-surface"
                  aria-label={`Remove tag ${tag}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        {!readOnly && (
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add tag..."
              className="flex-1 h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              className="px-2.5 h-7 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high"
            >
              Add
            </button>
          </form>
        )}
      </section>

      {/* Highlights */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
        <h3 className="font-label text-label-lg text-on-surface">
          Highlights ({highlights.length})
        </h3>
        <ul className="flex flex-col gap-1.5">
          {highlights.map((h, idx) => (
            <li
              key={`${idx}-${h.slice(0, 12)}`}
              className="rounded bg-warning-container/40 border-l-2 border-warning px-2.5 py-1.5 flex items-start justify-between gap-2"
            >
              <span className="font-body text-body-sm text-on-surface">{h}</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemoveHighlight(idx)}
                  className="text-on-surface-variant hover:text-error text-xs shrink-0"
                  aria-label="Remove highlight"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form onSubmit={handleAddHighlight} className="flex gap-1.5">
            <input
              type="text"
              value={newHighlight}
              onChange={(e) => setNewHighlight(e.target.value)}
              placeholder="Add quote or key highlight..."
              className="flex-1 h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              className="px-2.5 h-7 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high"
            >
              Save
            </button>
          </form>
        )}
      </section>

      {/* Notes */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
        <h3 className="font-label text-label-lg text-on-surface">
          Notes ({nodeNotes.length})
        </h3>
        <div className="flex flex-col gap-2">
          {nodeNotes.map((n) => (
            <div
              key={n.id}
              className="rounded bg-surface-container border border-outline-variant p-2.5 flex flex-col gap-1.5"
            >
              {editingNoteId === n.id ? (
                <>
                  <input
                    type="text"
                    value={editNoteTitle}
                    onChange={(e) => setEditNoteTitle(e.target.value)}
                    className="h-7 px-2 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                  <textarea
                    rows={2}
                    value={editNoteContent}
                    onChange={(e) => setEditNoteContent(e.target.value)}
                    className="p-2 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary resize-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSaveEditNote(n.id)}
                      className="px-2.5 h-6 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="px-2 h-6 rounded bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-md"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-sm text-on-surface">
                      {n.title}
                    </span>
                    {!readOnly && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEditNote(n)}
                          className="text-on-surface-variant hover:text-primary text-[11px] font-label"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.id)}
                          className="text-on-surface-variant hover:text-error text-xs"
                          aria-label="Delete note"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                  {n.content && (
                    <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-wrap">
                      {n.content}
                    </p>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
        {!readOnly && (
          <form onSubmit={handleAddNote} className="flex flex-col gap-1.5 pt-1">
            <input
              type="text"
              value={newNoteTitle}
              onChange={(e) => setNewNoteTitle(e.target.value)}
              placeholder="Note title..."
              className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <textarea
              rows={2}
              value={newNoteContent}
              onChange={(e) => setNewNoteContent(e.target.value)}
              placeholder="Write research note..."
              className="p-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary resize-none"
            />
            <button
              type="submit"
              className="h-7 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high"
            >
              + Add note
            </button>
          </form>
        )}
      </section>

      {/* Comments */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
        <h3 className="font-label text-label-lg text-on-surface">
          Comments ({comments.length})
        </h3>
        <ul className="flex flex-col gap-1.5">
          {comments.map((c) => (
            <li
              key={c.id}
              className="rounded bg-surface-container border border-outline-variant px-2.5 py-1.5 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="font-label text-label-md text-primary mr-1.5">
                  {c.author}
                </span>
                <span className="font-body text-body-sm text-on-surface">
                  {c.text}
                </span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleDeleteComment(c.id)}
                  className="text-on-surface-variant hover:text-error text-xs shrink-0"
                  aria-label="Delete comment"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && (
          <form onSubmit={handleAddComment} className="flex gap-1.5">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Add comment..."
              className="flex-1 h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              className="px-2.5 h-7 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high"
            >
              Post
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
