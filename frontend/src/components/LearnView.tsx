import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../api'
import { useStore } from '../store'
import type { AIRecommendation, BestBlogsArticle, KnowledgeCard, Note, Resource } from '../types'
import {
  IconBook,
  IconChat,
  IconCheck,
  IconClock,
  IconExternalLink,
  IconLoader,
  IconNote,
  IconPin,
  IconPlus,
  IconSearch,
  IconSend,
  IconSparkle,
  IconTrash,
  IconX,
  IconZap,
} from './SketchIcons'
import { toast } from './Toast'

type SubTab = 'notes' | 'resources' | 'cards'
type NoteCategory = Note['category']

interface RecommendationSeed {
  title: string
  url: string
  summary: string
  source: string
}

interface RecommendationCard extends RecommendationSeed {
  id: string | null
  is_read: number
}

const NOTE_CATEGORIES: Array<{ key: NoteCategory | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'learn', label: 'Learn' },
  { key: 'reflect', label: 'Reflect' },
  { key: 'idea', label: 'Idea' },
  { key: 'tweet', label: 'Tweet' },
  { key: 'article', label: 'Article' },
]

const CATEGORY_COLORS: Record<NoteCategory, string> = {
  learn: 'bg-primary/10 text-primary border-primary/40',
  reflect: 'bg-accent/10 text-accent border-accent/40',
  idea: 'bg-gold/10 text-gold border-gold/40',
  tweet: 'bg-sky/10 text-sky border-sky/40',
  article: 'bg-sketch-faint text-sketch-line border-sketch-border',
}

const FEED_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'featured', label: 'Featured' },
  { key: 'ai', label: 'AI' },
  { key: 'programming', label: 'Programming' },
  { key: 'product', label: 'Product' },
  { key: 'business', label: 'Business' },
]

function scoreBadgeColor(score: number) {
  if (score >= 85) return 'bg-primary/10 text-primary border-primary/40'
  if (score >= 70) return 'bg-gold/10 text-gold border-gold/40'
  return 'bg-sketch-faint text-sketch-line border-sketch-border'
}

function qualityBadge(score: number) {
  if (score >= 70) return 'bg-primary/10 text-primary border-primary/40'
  if (score >= 30) return 'bg-gold/10 text-gold border-gold/40'
  return 'bg-rose/10 text-rose border-rose/40'
}

function timeAgo(dateStr: string) {
  const ms = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function hostFromUrl(url: string) {
  try {
    const parsed = new URL(url)
    return parsed.hostname.replace(/^www\./, '')
  } catch {
    return 'Unknown source'
  }
}

function noteToEditorText(note: Note) {
  if (!note.title && !note.content) return ''
  if (!note.content) return note.title
  return `${note.title}\n${note.content}`
}

function splitEditorText(input: string) {
  const normalized = input.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  let title = (lines[0] || '').trim()
  let startIndex = 1

  if (!title) {
    const firstNonEmpty = lines.findIndex(line => line.trim().length > 0)
    if (firstNonEmpty >= 0) {
      title = lines[firstNonEmpty].trim()
      startIndex = firstNonEmpty + 1
    }
  }

  const content = lines.slice(startIndex).join('\n').trim()
  return { title: title || 'Untitled', content }
}

function normalizeRecommendation(rec: AIRecommendation) {
  const withExtra = rec as AIRecommendation & { summary?: string; source?: string; reason?: string }
  return {
    title: withExtra.title || 'Untitled resource',
    url: withExtra.url || '',
    summary: withExtra.summary || withExtra.reason || '',
    source: withExtra.source || hostFromUrl(withExtra.url || ''),
  }
}

export default function LearnView() {
  const {
    notes,
    knowledgeCards,
    resources,
    skills,
    people,
    refreshNotes,
    refreshKnowledgeCards,
    refreshResources,
  } = useStore()

  const [subTab, setSubTab] = useState<SubTab>('notes')

  const [notesLoading, setNotesLoading] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState<NoteCategory | 'all'>('all')
  const [noteSearch, setNoteSearch] = useState('')

  const [isCreating, setIsCreating] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [editorCategory, setEditorCategory] = useState<NoteCategory>('learn')
  const [editorSkillId, setEditorSkillId] = useState<string | null>(null)
  const [editorPersonId, setEditorPersonId] = useState<string | null>(null)
  const [noteSaving, setNoteSaving] = useState(false)
  const [noteAiLoading, setNoteAiLoading] = useState<string | null>(null)
  const [tweetText, setTweetText] = useState('')
  const [extractedCards, setExtractedCards] = useState<Array<{ front: string; back: string }>>([])
  const [noteChatOpen, setNoteChatOpen] = useState(false)
  const [noteChatInput, setNoteChatInput] = useState('')
  const [noteChatStreaming, setNoteChatStreaming] = useState(false)
  const [noteChatMessages, setNoteChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([])
  const noteChatScrollRef = useRef<HTMLDivElement | null>(null)

  const [feedCategory, setFeedCategory] = useState('featured')
  const [feedArticles, setFeedArticles] = useState<BestBlogsArticle[]>([])
  const [feedLoading, setFeedLoading] = useState(false)
  const [feedError, setFeedError] = useState(false)
  const [savingUrls, setSavingUrls] = useState<Set<string>>(new Set())

  const [recommendationSeeds, setRecommendationSeeds] = useState<RecommendationSeed[]>([])
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)
  const [recommendationsUnavailable, setRecommendationsUnavailable] = useState(false)
  const [resourcesInitialized, setResourcesInitialized] = useState(false)
  const [showAiRecs, setShowAiRecs] = useState(false)

  const [cardsInitialized, setCardsInitialized] = useState(false)
  const [reviewCardId, setReviewCardId] = useState<string | null>(null)
  const [reviewAnswerVisible, setReviewAnswerVisible] = useState(false)
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [newCardFront, setNewCardFront] = useState('')
  const [newCardBack, setNewCardBack] = useState('')
  const [cardCreating, setCardCreating] = useState(false)

  const editingNote = useMemo(
    () => (editingNoteId ? notes.find(note => note.id === editingNoteId) || null : null),
    [notes, editingNoteId],
  )

  const isEditing = isCreating || editingNoteId !== null

  useEffect(() => {
    refreshNotes()
      .catch(() => {})
      .finally(() => setNotesLoading(false))
  }, [refreshNotes])

  const loadRecommendations = useCallback(async () => {
    setRecommendationsLoading(true)
    try {
      const skillIds = skills.slice(0, 8).map(skill => skill.id)
      const result = await api.ai.recommendResources(skillIds.length > 0 ? skillIds : undefined)
      const seeds = (result.recommendations || [])
        .map(normalizeRecommendation)
        .filter(item => item.url.length > 0)
      setRecommendationSeeds(seeds)
      setRecommendationsUnavailable(Boolean(result.degraded) && seeds.length === 0)
    } catch {
      setRecommendationSeeds([])
      setRecommendationsUnavailable(true)
    } finally {
      setRecommendationsLoading(false)
    }
  }, [skills])

  const loadFeed = useCallback(async (category: string) => {
    setFeedLoading(true)
    setFeedError(false)
    try {
      const result = await api.resources.fetchFeed(category)
      setFeedArticles(result.articles || [])
    } catch {
      setFeedArticles([])
      setFeedError(true)
    } finally {
      setFeedLoading(false)
    }
  }, [])

  useEffect(() => {
    if (subTab !== 'resources' || resourcesInitialized) return
    setResourcesInitialized(true)
    refreshResources().catch(() => {})
    loadFeed(feedCategory).catch(() => {})
  }, [subTab, resourcesInitialized, refreshResources, loadFeed, feedCategory])

  useEffect(() => {
    if (subTab !== 'cards' || cardsInitialized) return
    setCardsInitialized(true)
    refreshKnowledgeCards().catch(() => {})
  }, [subTab, cardsInitialized, refreshKnowledgeCards])

  useEffect(() => {
    if (editingNoteId === undefined) return
    setNoteChatOpen(false)
    setNoteChatInput('')
    setNoteChatStreaming(false)
    setNoteChatMessages([])
  }, [editingNoteId])

  useEffect(() => {
    if (!noteChatOpen) return
    if (noteChatMessages.length === 0 && !noteChatStreaming) return
    const node = noteChatScrollRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [noteChatOpen, noteChatMessages, noteChatStreaming])

  const filteredNotes = useMemo(() => {
    let list = [...notes].sort((a, b) => {
      const pinDelta = (b.is_pinned || 0) - (a.is_pinned || 0)
      if (pinDelta !== 0) return pinDelta
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    })

    if (categoryFilter !== 'all') {
      list = list.filter(note => note.category === categoryFilter)
    }

    const query = noteSearch.trim().toLowerCase()
    if (query) {
      list = list.filter(note => (
        note.title.toLowerCase().includes(query)
        || note.content.toLowerCase().includes(query)
        || note.ai_summary.toLowerCase().includes(query)
      ))
    }

    return list
  }, [notes, categoryFilter, noteSearch])

  const recommendationCards = useMemo<RecommendationCard[]>(() => {
    const byUrl = new Map<string, Resource>()
    resources.forEach(resource => {
      byUrl.set(resource.url, resource)
    })

    return recommendationSeeds.map(seed => {
      const matched = byUrl.get(seed.url)
      return {
        ...seed,
        id: matched?.id || null,
        is_read: matched?.is_read || 0,
      }
    })
  }, [recommendationSeeds, resources])

  const dueCards = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return knowledgeCards.filter(card => card.next_review <= today)
  }, [knowledgeCards])

  const reviewCard = useMemo(
    () => (reviewCardId ? knowledgeCards.find(card => card.id === reviewCardId) || null : null),
    [knowledgeCards, reviewCardId],
  )

  const openNewNote = () => {
    setIsCreating(true)
    setEditingNoteId(null)
    setNoteText('')
    setEditorCategory('learn')
    setEditorSkillId(null)
    setEditorPersonId(null)
    setTweetText('')
    setExtractedCards([])
  }

  const openEditNote = (note: Note) => {
    setIsCreating(false)
    setEditingNoteId(note.id)
    setNoteText(noteToEditorText(note))
    setEditorCategory(note.category)
    setEditorSkillId(note.linked_skill_id)
    setEditorPersonId(note.linked_person_id)
    setTweetText('')
    setExtractedCards([])
  }

  const closeEditor = () => {
    setIsCreating(false)
    setEditingNoteId(null)
    setNoteText('')
    setTweetText('')
    setExtractedCards([])
  }

  const saveNote = async () => {
    if (!noteText.trim()) {
      toast('Write something first.', 'warning')
      return
    }

    const { title, content } = splitEditorText(noteText)
    const payload: Partial<Note> = {
      title,
      content,
      category: editorCategory,
      linked_skill_id: editorSkillId,
      linked_person_id: editorPersonId,
    }

    setNoteSaving(true)
    try {
      if (isCreating) {
        const created = await api.notes.create(payload)
        setIsCreating(false)
        setEditingNoteId(created.id)
        setNoteText(noteToEditorText(created))
        toast('Note created.', 'success')
      } else if (editingNoteId) {
        const updated = await api.notes.update(editingNoteId, payload)
        setNoteText(noteToEditorText(updated))
        toast('Note saved.', 'success')
      }

      await refreshNotes()
    } catch {
      toast('Could not save note.', 'error')
    } finally {
      setNoteSaving(false)
    }
  }

  const deleteNote = async () => {
    if (!editingNoteId || !window.confirm('Delete this note?')) return
    try {
      await api.notes.remove(editingNoteId)
      await refreshNotes()
      closeEditor()
      toast('Note deleted.', 'success')
    } catch {
      toast('Could not delete note.', 'error')
    }
  }

  const togglePin = async (note: Note) => {
    try {
      const updated = await api.notes.togglePin(note.id)
      await refreshNotes()
      if (editingNoteId === updated.id) {
        setEditingNoteId(updated.id)
      }
      toast(updated.is_pinned ? 'Pinned.' : 'Unpinned.', 'info')
    } catch {
      toast('Could not update pin.', 'error')
    }
  }

  const runAiSummary = async () => {
    if (!editingNoteId) {
      toast('Save the note before using AI.', 'warning')
      return
    }

    setNoteAiLoading('summary')
    try {
      const result = await api.ai.noteSummary(editingNoteId)
      await api.notes.update(editingNoteId, { ai_summary: result.summary })
      await refreshNotes()
      toast('AI summary generated.', 'success')
    } catch {
      toast('Could not generate AI summary.', 'error')
    } finally {
      setNoteAiLoading(null)
    }
  }

  const runExtractCards = async () => {
    if (!editingNoteId) {
      toast('Save the note before extracting cards.', 'warning')
      return
    }

    setNoteAiLoading('extract')
    try {
      const result = await api.ai.extractCards(editingNoteId)
      setExtractedCards(result.cards || [])
      toast(`Extracted ${result.cards.length} cards.`, 'success')
    } catch {
      toast('Could not extract cards.', 'error')
    } finally {
      setNoteAiLoading(null)
    }
  }

  const saveExtractedCards = async () => {
    if (!editingNoteId || extractedCards.length === 0) return

    setNoteAiLoading('save-cards')
    try {
      for (const card of extractedCards) {
        await api.knowledgeCards.create({
          note_id: editingNoteId,
          skill_id: editorSkillId,
          front: card.front,
          back: card.back,
        })
      }
      await refreshKnowledgeCards()
      setExtractedCards([])
      toast('Knowledge cards saved.', 'success')
    } catch {
      toast('Could not save extracted cards.', 'error')
    } finally {
      setNoteAiLoading(null)
    }
  }

  const runGenerateTweet = async () => {
    if (!editingNoteId) {
      toast('Save the note before generating a tweet.', 'warning')
      return
    }

    setNoteAiLoading('tweet')
    try {
      const result = await api.ai.generateTweet(editingNoteId)
      setTweetText(result.tweet)
      toast('Tweet generated.', 'success')
    } catch {
      toast('Could not generate tweet.', 'error')
    } finally {
      setNoteAiLoading(null)
    }
  }

  const sendNoteChat = async () => {
    const prompt = noteChatInput.trim()
    if (!prompt || noteChatStreaming) return

    const noteTitle = splitEditorText(noteText).title
    const systemMessage = {
      role: 'system',
      content: `The user is working on a note titled "${noteTitle}". Note content:\n${noteText}\n\nHelp them with questions about this note.`,
    }
    const userMessage = { role: 'user' as const, content: prompt }
    const history = [...noteChatMessages, userMessage]

    setNoteChatInput('')
    setNoteChatStreaming(true)
    setNoteChatMessages(prev => [...prev, userMessage, { role: 'assistant', content: '' }])

    try {
      const response = await api.ai.chat([
        systemMessage,
        ...history.map(message => ({ role: message.role, content: message.content })),
      ])

      if (!response.ok || !response.body) {
        throw new Error('Chat request failed')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let streamDone = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue

          try {
            const json = JSON.parse(line.slice(6)) as { delta?: string; done?: boolean }
            if (json.done) {
              streamDone = true
              break
            }
            if (json.delta) {
              setNoteChatMessages(prev => {
                if (prev.length === 0) return prev
                const next = [...prev]
                const lastIndex = next.length - 1
                const last = next[lastIndex]
                if (last.role !== 'assistant') return prev
                next[lastIndex] = { ...last, content: `${last.content}${json.delta}` }
                return next
              })
            }
          } catch {}
        }

        if (streamDone) break
      }
    } catch {
      setNoteChatMessages(prev => {
        if (prev.length === 0) return prev
        const next = [...prev]
        const lastIndex = next.length - 1
        const last = next[lastIndex]
        if (last.role !== 'assistant') return prev
        next[lastIndex] = { ...last, content: last.content || 'Sorry, I could not respond right now.' }
        return next
      })
      toast('Could not send chat message.', 'error')
    } finally {
      setNoteChatStreaming(false)
    }
  }

  const savedUrlSet = useMemo(() => {
    const s = new Set<string>()
    resources.forEach(r => { s.add(r.url) })
    return s
  }, [resources])

  const handleFeedCategoryChange = (key: string) => {
    setFeedCategory(key)
    loadFeed(key).catch(() => {})
  }

  const saveArticle = async (article: BestBlogsArticle) => {
    setSavingUrls(prev => new Set(prev).add(article.url))
    try {
      await api.resources.create({
        title: article.title,
        url: article.url,
        summary: article.summary,
        source: article.source || article.author || 'BestBlogs',
        image_url: article.image_url,
        score: article.score,
        category: article.category,
        tags: article.tags,
        read_time: article.read_time,
        author: article.author,
        published_at: article.published_at,
        is_read: 0,
      })
      await refreshResources()
      toast('Article saved.', 'success')
    } catch {
      toast('Could not save article.', 'error')
    } finally {
      setSavingUrls(prev => {
        const next = new Set(prev)
        next.delete(article.url)
        return next
      })
    }
  }

  const toggleRecommendationRead = async (resource: RecommendationCard) => {
    try {
      const nextRead = resource.is_read === 1 ? 0 : 1
      if (resource.id) {
        await api.resources.update(resource.id, { is_read: nextRead })
      } else {
        await api.resources.create({
          skill_id: null,
          title: resource.title,
          url: resource.url,
          summary: resource.summary,
          source: resource.source,
          is_read: nextRead,
        })
      }
      await refreshResources()
      toast(nextRead === 1 ? 'Marked as read.' : 'Marked as unread.', 'success')
    } catch {
      toast('Could not update read state.', 'error')
    }
  }

  const createCard = async () => {
    if (!newCardFront.trim() || !newCardBack.trim()) {
      toast('Front and back are required.', 'warning')
      return
    }

    setCardCreating(true)
    try {
      await api.knowledgeCards.create({
        front: newCardFront.trim(),
        back: newCardBack.trim(),
        skill_id: editorSkillId,
        note_id: editingNoteId,
      })
      setNewCardFront('')
      setNewCardBack('')
      await refreshKnowledgeCards()
      toast('Knowledge card created.', 'success')
    } catch {
      toast('Could not create card.', 'error')
    } finally {
      setCardCreating(false)
    }
  }

  const removeCard = async (card: KnowledgeCard) => {
    if (!window.confirm('Delete this card?')) return
    try {
      await api.knowledgeCards.remove(card.id)
      await refreshKnowledgeCards()
      if (reviewCardId === card.id) {
        setReviewCardId(null)
        setReviewAnswerVisible(false)
      }
      toast('Card deleted.', 'success')
    } catch {
      toast('Could not delete card.', 'error')
    }
  }

  const submitReview = async (success: boolean) => {
    if (!reviewCardId) return
    setReviewSubmitting(true)
    try {
      await api.knowledgeCards.review(reviewCardId, success)
      await refreshKnowledgeCards()
      setReviewCardId(null)
      setReviewAnswerVisible(false)
      toast(success ? 'Marked as known.' : 'Marked for relearn.', 'success')
    } catch {
      toast('Could not submit review.', 'error')
    } finally {
      setReviewSubmitting(false)
    }
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div className="sketch-card p-4 md:p-5 bg-paper/95">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            {(['notes', 'resources', 'cards'] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setSubTab(tab)}
                className={`px-5 py-2 text-sm font-hand font-bold capitalize transition-all border-2 ${subTab === tab ? 'bg-primary text-white border-primary-dark shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
                style={{ borderRadius: '8px 3px 8px 3px' }}
              >
                {tab === 'notes' ? <IconNote className="w-4 h-4 inline mr-1" /> : tab === 'resources' ? <IconBook className="w-4 h-4 inline mr-1" /> : <IconSparkle className="w-4 h-4 inline mr-1" />}
                {tab === 'notes' ? 'Notes' : tab === 'resources' ? 'Resources' : 'Cards'}
              </button>
            ))}
          </div>
          {subTab === 'notes' && !isEditing && (
            <button type="button" onClick={openNewNote} className="btn-primary flex items-center gap-1.5 text-sm whitespace-nowrap">
              <IconPlus className="w-4 h-4" />
              New Note
            </button>
          )}
        </div>
      </div>

      {subTab === 'notes' && !isEditing && (
        <>
          <div className="relative">
            <IconSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-sketch-line" />
            <input
              value={noteSearch}
              onChange={event => setNoteSearch(event.target.value)}
              placeholder="Search notes"
              className="input-field pl-9 text-sm"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {NOTE_CATEGORIES.map(category => (
              <button
                key={category.key}
                type="button"
                onClick={() => setCategoryFilter(category.key)}
                className={`flex-shrink-0 px-4 py-1.5 text-sm font-hand font-bold border-2 transition-all ${categoryFilter === category.key ? 'bg-primary text-white border-primary-dark shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
                style={{ borderRadius: '8px 3px 8px 3px' }}
              >
                {category.label}
              </button>
            ))}
          </div>

          {notesLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map(item => (
                <div key={item} className="sketch-card p-4 animate-pulse space-y-3">
                  <div className="h-5 w-2/3 bg-sketch-faint rounded" />
                  <div className="h-3 w-full bg-sketch-faint rounded" />
                  <div className="h-3 w-4/5 bg-sketch-faint rounded" />
                </div>
              ))}
            </div>
          )}

          {!notesLoading && filteredNotes.length === 0 && (
            <div className="sketch-card p-10 md:p-16 text-center bg-paper/95">
              <div className="mx-auto w-28 h-28 mb-4 border-2 border-sketch-border bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px', boxShadow: '3px 3px 0px #C4B5A0' }}>
                <IconNote className="w-14 h-14 text-primary" />
              </div>
              <h3 className="font-hand text-2xl text-ink">No matching notes</h3>
              <p className="text-sm text-sketch-line font-body mt-2">Start writing to turn progress into knowledge.</p>
            </div>
          )}

          {!notesLoading && filteredNotes.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredNotes.map(note => (
                <button key={note.id} type="button" onClick={() => openEditNote(note)} className="sketch-card p-4 bg-paper/95 text-left w-full">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-hand font-bold text-ink text-base leading-tight flex-1">{note.title || 'Untitled'}</h4>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <label
                        className="p-1 hover:bg-paper cursor-pointer inline-flex"
                        style={{ borderRadius: '6px 2px 6px 2px' }}
                        onClick={(event) => { event.stopPropagation() }}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.stopPropagation(); togglePin(note).catch(() => {}) } }}
                      >
                        <input
                          type="checkbox"
                          checked={note.is_pinned === 1}
                          title={note.is_pinned === 1 ? 'Unpin note' : 'Pin note'}
                          onChange={() => { togglePin(note).catch(() => {}) }}
                          className="sr-only"
                        />
                        <IconPin className={`w-3.5 h-3.5 ${note.is_pinned === 1 ? 'text-gold' : 'text-sketch-line'}`} />
                      </label>
                      <span className={`badge text-[10px] ${qualityBadge(note.quality_score)}`}>{note.quality_score}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className={`badge text-[10px] ${CATEGORY_COLORS[note.category]}`}>{note.category}</span>
                    <span className="text-[10px] text-sketch-line font-body flex items-center gap-1">
                      <IconClock className="w-3 h-3" />
                      {timeAgo(note.updated_at)}
                    </span>
                  </div>

                  <p className="text-xs text-sketch-line font-body mt-2 line-clamp-2">
                    {note.ai_summary || 'No AI summary yet. Open note and run AI Summary.'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'notes' && isEditing && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={closeEditor} className="btn-ghost text-sm flex items-center gap-1">
              <IconX className="w-4 h-4" />
              Back
            </button>
            <button type="button" onClick={saveNote} disabled={noteSaving} className="btn-primary text-sm flex items-center gap-2">
              {noteSaving && <IconLoader className="w-4 h-4" />}
              Save
            </button>
          </div>

          <div className="sketch-card p-4 md:p-5 bg-paper/95">
            <textarea
              value={noteText}
              onChange={event => setNoteText(event.target.value)}
              placeholder="Start writing... First line becomes the title automatically"
              className="input-field min-h-[320px] resize-y font-body text-sm leading-relaxed"
            />

            <div className="mt-4 pt-3 border-t-2 border-dashed border-sketch-faint grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <p className="label-text">Category</p>
                <select value={editorCategory} onChange={event => setEditorCategory(event.target.value as NoteCategory)} className="input-field text-sm">
                  {NOTE_CATEGORIES.filter(item => item.key !== 'all').map(item => (
                    <option key={item.key} value={item.key}>{item.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <p className="label-text">Skill</p>
                <select value={editorSkillId || ''} onChange={event => setEditorSkillId(event.target.value || null)} className="input-field text-sm">
                  <option value="">None</option>
                  {skills.map(skill => (
                    <option key={skill.id} value={skill.id}>{skill.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <p className="label-text">Person</p>
                <select value={editorPersonId || ''} onChange={event => setEditorPersonId(event.target.value || null)} className="input-field text-sm">
                  <option value="">None</option>
                  {people.map(person => (
                    <option key={person.id} value={person.id}>{person.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {editingNote && (
              <div className="mt-3 pt-3 border-t-2 border-dashed border-sketch-faint">
                <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => togglePin(editingNote)} className="btn-ghost text-sm flex items-center gap-1">
                  <IconPin className="w-4 h-4" />
                  {editingNote.is_pinned ? 'Unpin' : 'Pin'}
                </button>
                <button type="button" onClick={runAiSummary} disabled={noteAiLoading === 'summary'} className="btn-accent text-sm flex items-center gap-1">
                  {noteAiLoading === 'summary' ? <IconLoader className="w-4 h-4" /> : <IconSparkle className="w-4 h-4" />}
                  AI Summary
                </button>
                <button type="button" onClick={runExtractCards} disabled={noteAiLoading === 'extract'} className="btn-ghost text-sm flex items-center gap-1">
                  {noteAiLoading === 'extract' ? <IconLoader className="w-4 h-4" /> : <IconSparkle className="w-4 h-4" />}
                  Extract Cards
                </button>
                <button type="button" onClick={runGenerateTweet} disabled={noteAiLoading === 'tweet'} className="btn-ghost text-sm flex items-center gap-1">
                  {noteAiLoading === 'tweet' ? <IconLoader className="w-4 h-4" /> : <IconZap className="w-4 h-4" />}
                  Generate Tweet
                </button>
                <button type="button" onClick={deleteNote} className="btn-ghost text-sm text-rose flex items-center gap-1">
                  <IconTrash className="w-4 h-4" />
                  Delete
                </button>
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setNoteChatOpen(prev => !prev)}
                    className="btn-ghost text-sm flex items-center gap-1"
                  >
                    <IconChat className="w-4 h-4" />
                    Chat
                  </button>

                  {noteChatOpen && (
                    <div className="mt-2 bg-accent/5 border-2 border-accent/20 p-3 space-y-2" style={{ borderRadius: '12px 4px 12px 4px' }}>
                      <div ref={noteChatScrollRef} className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                        {noteChatMessages.length === 0 && (
                          <p className="text-xs font-body text-sketch-line">Ask anything about this note.</p>
                        )}
                        {noteChatMessages.map((message, index) => (
                          <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-[88%] px-3 py-2 text-sm font-body whitespace-pre-wrap ${message.role === 'user' ? 'bg-primary/10 text-ink' : 'bg-accent/5 text-ink border border-accent/20'}`}
                              style={{ borderRadius: '12px 4px 12px 4px' }}
                            >
                              {message.content || (noteChatStreaming && message.role === 'assistant' ? <span className="inline-flex items-center gap-1 text-sketch-line"><span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />Thinking...</span> : '')}
                            </div>
                          </div>
                        ))}
                        {noteChatStreaming && noteChatMessages.length > 0 && noteChatMessages[noteChatMessages.length - 1]?.content && (
                          <p className="text-xs font-body text-sketch-line animate-pulse">Thinking...</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          value={noteChatInput}
                          onChange={event => setNoteChatInput(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              sendNoteChat().catch(() => {})
                            }
                          }}
                          disabled={noteChatStreaming}
                          placeholder="Ask about this note..."
                          className="input-field text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => { sendNoteChat().catch(() => {}) }}
                          disabled={noteChatStreaming || !noteChatInput.trim()}
                          className="btn-primary text-sm inline-flex items-center gap-1 px-3"
                        >
                          {noteChatStreaming ? <IconLoader className="w-4 h-4" /> : <IconSend className="w-4 h-4" />}
                          Send
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {editingNote?.ai_summary && (
              <div className="mt-3 bg-accent/5 border-2 border-accent/20 p-3" style={{ borderRadius: '12px 4px 12px 4px' }}>
                <p className="text-xs font-hand font-bold text-accent mb-1">AI Summary</p>
                <p className="text-sm font-body text-ink">{editingNote.ai_summary}</p>
              </div>
            )}

            {tweetText && (
              <div className="mt-3 bg-primary/5 border-2 border-primary/20 p-3" style={{ borderRadius: '12px 4px 12px 4px' }}>
                <p className="text-xs font-hand font-bold text-primary mb-1">Generated Tweet</p>
                <p className="text-sm font-body text-ink whitespace-pre-wrap">{tweetText}</p>
              </div>
            )}

            {extractedCards.length > 0 && (
              <div className="mt-3 bg-gold/5 border-2 border-gold/20 p-3 space-y-2" style={{ borderRadius: '12px 4px 12px 4px' }}>
                <p className="text-xs font-hand font-bold text-gold">Extracted Cards ({extractedCards.length})</p>
                {extractedCards.map(card => (
                  <div key={`${card.front}-${card.back}`} className="bg-paper/80 border border-sketch-faint p-2" style={{ borderRadius: '8px 3px 8px 3px' }}>
                    <p className="text-sm font-hand font-bold text-ink">{card.front}</p>
                    <p className="text-sm font-body text-sketch-line mt-1">{card.back}</p>
                  </div>
                ))}
                <button type="button" onClick={saveExtractedCards} disabled={noteAiLoading === 'save-cards'} className="btn-primary text-sm">
                  {noteAiLoading === 'save-cards' ? 'Saving...' : 'Save Cards'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'resources' && (
        <div className="space-y-4">
          {/* Feed category filter tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {FEED_CATEGORIES.map(cat => (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleFeedCategoryChange(cat.key)}
                className={`flex-shrink-0 px-4 py-1.5 text-sm font-hand font-bold border-2 transition-all ${feedCategory === cat.key ? 'bg-primary text-white border-primary-dark shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
                style={{ borderRadius: '8px 3px 8px 3px' }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Loading skeleton */}
          {feedLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map(item => (
                <div key={item} className="sketch-card bg-paper/95 animate-pulse overflow-hidden" style={{ borderRadius: '12px 4px 12px 4px' }}>
                  <div className="h-[160px] bg-sketch-faint" />
                  <div className="p-4 space-y-2">
                    <div className="h-4 w-3/4 bg-sketch-faint rounded" />
                    <div className="h-3 w-full bg-sketch-faint rounded" />
                    <div className="h-3 w-1/2 bg-sketch-faint rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error state */}
          {!feedLoading && feedError && feedArticles.length === 0 && (
            <div className="sketch-card p-10 text-center bg-paper/95">
              <IconBook className="w-10 h-10 mx-auto mb-3 text-sketch-faint" />
              <p className="font-hand font-bold text-sketch-line">Could not load articles</p>
              <button type="button" onClick={() => loadFeed(feedCategory).catch(() => {})} className="btn-ghost text-sm mt-3">
                Try Again
              </button>
            </div>
          )}

          {/* Empty state */}
          {!feedLoading && !feedError && feedArticles.length === 0 && (
            <div className="sketch-card p-10 text-center bg-paper/95">
              <IconBook className="w-10 h-10 mx-auto mb-3 text-sketch-faint" />
              <p className="font-hand font-bold text-sketch-line">No articles in this feed yet</p>
            </div>
          )}

          {/* Article cards grid */}
          {!feedLoading && feedArticles.length > 0 && (
            <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
              {feedArticles.map(article => {
                const isSaved = savedUrlSet.has(article.url)
                const isSaving = savingUrls.has(article.url)
                return (
                  <div
                    key={article.url}
                    className="sketch-card bg-paper/95 overflow-hidden flex flex-col"
                    style={{ borderRadius: '12px 4px 12px 4px' }}
                  >
                    {/* Cover image or fallback gradient */}
                    {article.image_url ? (
                      <img
                        src={article.image_url}
                        alt=""
                        className="w-full h-[160px] object-cover"
                        onError={(e) => {
                          const target = e.currentTarget
                          target.style.display = 'none'
                          const next = target.nextElementSibling as HTMLElement | null
                          if (next) next.style.display = 'flex'
                        }}
                      />
                    ) : null}
                    <div
                      className="w-full h-[160px] items-center justify-center"
                      style={{
                        display: article.image_url ? 'none' : 'flex',
                        background: 'linear-gradient(135deg, #E8DFD1 0%, #C4B5A0 100%)',
                      }}
                    >
                      <IconBook className="w-12 h-12 text-white/60" />
                    </div>

                    <div className="p-4 flex flex-col flex-1">
                      {/* Title */}
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-hand font-bold text-sm text-ink hover:text-primary line-clamp-2 leading-tight inline-flex items-start gap-1"
                      >
                        <span>{article.title}</span>
                        <IconExternalLink className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      </a>

                      {/* Meta: source, score badge, category */}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <span className="text-[10px] text-sketch-line font-body">{article.author || article.source || 'Unknown'}</span>
                        {article.score > 0 && (
                          <span className={`badge text-[10px] ${scoreBadgeColor(article.score)}`}>
                            {article.score}
                          </span>
                        )}
                        {article.category && (
                          <span className="badge text-[10px] bg-sky/10 text-sky border-sky/40">{article.category}</span>
                        )}
                      </div>

                      {/* Summary */}
                      <p className="text-xs font-body text-sketch-line mt-2 line-clamp-2 flex-1">
                        {article.summary || 'No summary available.'}
                      </p>

                      {/* Tags */}
                      {article.tags && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {article.tags.split(',').slice(0, 3).map(tag => (
                            <span key={tag.trim()} className="text-[9px] px-1.5 py-0.5 bg-sketch-faint/50 text-sketch-line font-body" style={{ borderRadius: '4px 2px 4px 2px' }}>
                              {tag.trim()}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Footer: read time + save button */}
                      <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-sketch-faint">
                        <div className="flex items-center gap-2 text-[10px] text-sketch-line font-body">
                          {article.read_time > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <IconClock className="w-3 h-3" />
                              {article.read_time}m
                            </span>
                          )}
                          {article.published_at && (
                            <span>{timeAgo(article.published_at)}</span>
                          )}
                        </div>

                        {isSaved ? (
                          <span className="text-xs px-2.5 py-1 border-2 border-primary/40 text-primary bg-primary/10 inline-flex items-center gap-1" style={{ borderRadius: '8px 3px 8px 3px' }}>
                            <IconCheck className="w-3.5 h-3.5" />
                            Saved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => { saveArticle(article).catch(() => {}) }}
                            disabled={isSaving}
                            className="text-xs px-2.5 py-1 border-2 border-sketch-faint text-sketch-line bg-paper hover:border-primary hover:text-primary transition-colors inline-flex items-center gap-1"
                            style={{ borderRadius: '8px 3px 8px 3px' }}
                          >
                            {isSaving ? <IconLoader className="w-3.5 h-3.5" /> : <IconPlus className="w-3.5 h-3.5" />}
                            Save
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* AI Recommendations (collapsible secondary section) */}
          <div className="border-t-2 border-dashed border-sketch-faint pt-4">
            <button
              type="button"
              onClick={() => {
                setShowAiRecs(!showAiRecs)
                if (!showAiRecs && recommendationSeeds.length === 0 && !recommendationsLoading) {
                  loadRecommendations().catch(() => {})
                }
              }}
              className="flex items-center gap-2 font-hand font-bold text-sm text-sketch-line hover:text-ink transition-colors"
            >
              <IconSparkle className="w-4 h-4" />
              AI Recommendations
              <span className="text-xs font-body">({showAiRecs ? 'hide' : 'show'})</span>
            </button>

            {showAiRecs && (
              <div className="mt-3 space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => loadRecommendations().catch(() => {})}
                    className="btn-ghost text-sm flex items-center gap-1"
                    disabled={recommendationsLoading}
                  >
                    {recommendationsLoading ? <IconLoader className="w-4 h-4" /> : <IconSparkle className="w-4 h-4" />}
                    Refresh
                  </button>
                </div>

                {recommendationsLoading && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[1, 2, 3].map(item => (
                      <div key={item} className="sketch-card p-4 bg-paper/95 animate-pulse space-y-2">
                        <div className="h-4 w-2/3 bg-sketch-faint rounded" />
                        <div className="h-3 w-full bg-sketch-faint rounded" />
                        <div className="h-3 w-1/2 bg-sketch-faint rounded" />
                      </div>
                    ))}
                  </div>
                )}

                {!recommendationsLoading && recommendationCards.length === 0 && (
                  <div className="sketch-card p-8 text-center bg-paper/95">
                    <p className="font-hand font-bold text-sm text-sketch-line">
                      {recommendationsUnavailable ? 'AI recommendations unavailable' : 'No recommendations yet'}
                    </p>
                  </div>
                )}

                {!recommendationsLoading && recommendationCards.length > 0 && (
                  <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {recommendationCards.map(resource => (
                      <div key={`${resource.url}-${resource.title}`} className={`sketch-card p-4 bg-paper/95 ${resource.is_read === 1 ? 'opacity-70' : ''}`}>
                        <a href={resource.url} target="_blank" rel="noreferrer" className="font-hand font-bold text-sm text-ink hover:text-primary inline-flex items-start gap-1">
                          <span className="line-clamp-2">{resource.title}</span>
                          <IconExternalLink className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                        </a>
                        <p className="text-xs font-body text-sketch-line mt-2 line-clamp-3">{resource.summary || 'No summary available.'}</p>
                        <div className="flex items-center justify-between gap-2 mt-3">
                          <span className="badge text-[10px] bg-sketch-faint text-sketch-line">{resource.source}</span>
                          <button
                            type="button"
                            onClick={() => toggleRecommendationRead(resource)}
                            className={`text-xs px-2.5 py-1 border-2 ${resource.is_read === 1 ? 'border-primary/40 text-primary bg-primary/10' : 'border-sketch-faint text-sketch-line bg-paper'}`}
                            style={{ borderRadius: '8px 3px 8px 3px' }}
                          >
                            <span className="inline-flex items-center gap-1">
                              <IconCheck className="w-3.5 h-3.5" />
                              {resource.is_read === 1 ? 'Read' : 'Mark Read'}
                            </span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'cards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="font-hand font-bold text-lg text-ink flex items-center gap-2">
              <IconSparkle className="w-5 h-5 text-accent" />
              Knowledge Cards
              <span className="text-sm text-sketch-line font-body">({knowledgeCards.length} total, {dueCards.length} due)</span>
            </h3>
          </div>

          {reviewCard && (
            <div className="sketch-card p-6 md:p-8 bg-paper/95">
              <div className="flex items-center justify-between gap-2 mb-4">
                <p className="text-xs text-sketch-line font-body">Review mode</p>
                <button type="button" onClick={() => { setReviewCardId(null); setReviewAnswerVisible(false) }} className="btn-ghost text-xs">Exit</button>
              </div>

              <div className="min-h-[120px] flex items-center justify-center text-center">
                <div>
                  <p className="font-hand font-bold text-xl text-ink">{reviewCard.front}</p>
                  {reviewAnswerVisible && (
                    <div className="mt-4 pt-4 border-t-2 border-dashed border-sketch-faint">
                      <p className="font-body text-ink text-base">{reviewCard.back}</p>
                    </div>
                  )}
                </div>
              </div>

              {!reviewAnswerVisible ? (
                <button type="button" onClick={() => setReviewAnswerVisible(true)} className="btn-primary mt-6">Show Answer</button>
              ) : (
                <div className="flex items-center gap-3 mt-6">
                  <button type="button" onClick={() => submitReview(false)} disabled={reviewSubmitting} className="btn-ghost border-2 border-rose/30 text-rose">Don't Know</button>
                  <button type="button" onClick={() => submitReview(true)} disabled={reviewSubmitting} className="btn-primary">Know</button>
                </div>
              )}
            </div>
          )}

          <div className="sketch-card p-4 md:p-5 bg-paper/95 space-y-3">
            <p className="label-text">Create Card</p>
            <input
              value={newCardFront}
              onChange={event => setNewCardFront(event.target.value)}
              placeholder="Front"
              className="input-field text-sm"
            />
            <textarea
              value={newCardBack}
              onChange={event => setNewCardBack(event.target.value)}
              placeholder="Back"
              className="input-field text-sm min-h-[100px] resize-y"
            />
            <button type="button" onClick={createCard} disabled={cardCreating} className="btn-primary text-sm inline-flex items-center gap-1.5">
              {cardCreating && <IconLoader className="w-4 h-4" />}
              Create
            </button>
          </div>

          {knowledgeCards.length === 0 && (
            <div className="sketch-card p-10 text-center bg-paper/95">
              <IconSparkle className="w-10 h-10 mx-auto mb-3 text-sketch-faint" />
              <p className="font-hand font-bold text-sketch-line">No cards yet</p>
            </div>
          )}

          {knowledgeCards.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {knowledgeCards.map(card => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => { setReviewCardId(card.id); setReviewAnswerVisible(false) }}
                  className="sketch-card p-4 bg-paper/95 text-left w-full"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-hand font-bold text-ink line-clamp-2 flex-1">{card.front}</p>
                    <label
                      className="p-1 text-rose hover:bg-rose/10 cursor-pointer inline-flex"
                      style={{ borderRadius: '6px 2px 6px 2px' }}
                      onClick={(event) => { event.stopPropagation() }}
                      onKeyDown={(event) => { if (event.key === 'Enter') { event.stopPropagation(); removeCard(card).catch(() => {}) } }}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        title="Delete card"
                        onChange={() => { removeCard(card).catch(() => {}) }}
                      />
                      <IconTrash className="w-4 h-4" />
                    </label>
                  </div>

                  <p className="text-xs text-sketch-line font-body mt-2 line-clamp-2">{card.back}</p>

                  <div className="flex items-center gap-2 mt-3 text-[10px] text-sketch-line font-body flex-wrap">
                    <span className="badge bg-fresh-50 text-sketch-line">Next: {card.next_review || '-'}</span>
                    <span className="badge bg-fresh-50 text-sketch-line">Reviews: {card.review_count}</span>
                    <span className="badge bg-fresh-50 text-sketch-line">Ease: {card.ease_factor.toFixed(2)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
