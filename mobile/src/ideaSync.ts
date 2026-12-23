import { createIdea, createIdeaCategory, deleteIdea, deleteIdeaCategory, getIdeaStore } from './api';
import {
  loadIdeaCategories,
  loadIdeaPendingDeletes,
  loadIdeas,
  saveIdeaCategories,
  saveIdeaLastSyncedAt,
  saveIdeaPendingDeletes,
  saveIdeas,
} from './storage';
import type { LocalIdea, LocalIdeaCategory } from './types';

export interface IdeaSyncResult {
  categories: LocalIdeaCategory[];
  ideas: LocalIdea[];
  lastSyncedAt: string;
}

function isNotFound(e: unknown): boolean {
  return e instanceof Error && /not found/i.test(e.message);
}

// Push whatever changed locally up to the server (categories before ideas, so
// a brand-new idea's brand-new category already exists by the time the idea
// is pushed), then pull the authoritative store and let it become the new
// local truth. Every push is keyed by the item's own locally-generated id
// (see src/id.ts), and the server's create endpoints upsert on that id (see
// server/api/v1/endpoints/ideas.py), so re-running a sync after a dropped
// connection never creates a duplicate.
export async function syncIdeas(backendUrl: string, token: string): Promise<IdeaSyncResult> {
  const [categories, ideas, pendingDeletes] = await Promise.all([
    loadIdeaCategories(),
    loadIdeas(),
    loadIdeaPendingDeletes(),
  ]);

  for (const cat of categories) {
    if (!cat.dirty) continue;
    await createIdeaCategory(backendUrl, token, cat.name, cat.id);
  }

  for (const idea of ideas) {
    if (!idea.dirty) continue;
    await createIdea(backendUrl, token, idea.content, idea.categoryIds, idea.id);
  }

  for (const id of pendingDeletes.ideaIds) {
    try {
      await deleteIdea(backendUrl, token, id);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }

  for (const id of pendingDeletes.categoryIds) {
    try {
      await deleteIdeaCategory(backendUrl, token, id);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }

  const store = await getIdeaStore(backendUrl, token);
  const freshCategories: LocalIdeaCategory[] = store.categories.map(cat => ({ ...cat, dirty: false }));
  const freshIdeas: LocalIdea[] = store.ideas.map(idea => ({
    id: idea.id,
    content: idea.content,
    categoryIds: idea.category_ids,
    createdAt: idea.created_at,
    updatedAt: idea.updated_at,
    dirty: false,
  }));
  const lastSyncedAt = new Date().toISOString();

  await Promise.all([
    saveIdeaCategories(freshCategories),
    saveIdeas(freshIdeas),
    saveIdeaPendingDeletes({ ideaIds: [], categoryIds: [] }),
    saveIdeaLastSyncedAt(lastSyncedAt),
  ]);

  return { categories: freshCategories, ideas: freshIdeas, lastSyncedAt };
}
