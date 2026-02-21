import * as d3 from 'd3'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts'
import * as api from '../api'
import { useStore } from '../store'
import type { Dimension, GapItem, Interaction, Person, Skill, SkillDetail } from '../types'
import {
  IconCheck,
  IconExternalLink,
  IconLoader,
  IconPlus,
  IconSearch,
  IconStar,
  IconTarget,
  IconTrash,
  IconTree,
  IconUser,
} from './SketchIcons'
import { toast } from './Toast'

type SkillFilter = 'all' | Dimension['category']

const SKILL_FILTERS: Array<{ key: SkillFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'tech', label: 'Tech' },
  { key: 'soft', label: 'Soft' },
  { key: 'business', label: 'Business' },
  { key: 'health', label: 'Health' },
]

const RELATION_TYPES: Person['relation_type'][] = ['mentor', 'collaborator', 'peer', 'knows']
const AVATAR_COLORS = ['#5B8C5A', '#60A5FA', '#F59E0B', '#F472B6', '#14B8A6', '#8B5CF6']

type PeopleGraphNode = d3.SimulationNodeDatum & {
  id: string
  name: string
  initials: string
  avatarColor: string
  isNorthStar: boolean
}

type PeopleGraphLink = d3.SimulationLinkDatum<PeopleGraphNode> & {
  source: string | PeopleGraphNode
  target: string | PeopleGraphNode
  key: string
}

function clampPct(value: number) {
  if (!Number.isFinite(value)) return 0
  if (value < 0) return 0
  if (value > 100) return 100
  return Math.round(value)
}

function skillProgress(skill: Pick<Skill, 'accumulated_hours' | 'target_hours'>) {
  if (skill.target_hours <= 0) return 0
  return clampPct((skill.accumulated_hours / skill.target_hours) * 100)
}

function contributionScore(linkedNotes: number, interactionCount: number) {
  return linkedNotes * 2 + interactionCount * 3
}

function relationLabel(value: Person['relation_type']) {
  if (value === 'collaborator') return 'Collaborator'
  if (value === 'mentor') return 'Mentor'
  if (value === 'peer') return 'Peer'
  return 'Knows'
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString()
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0
  if (value < 0) return 0
  if (value > 5) return 5
  return Number(value.toFixed(1))
}

export default function SkillsView() {
  const {
    dimensions,
    skills,
    people,
    interactions,
    tasks,
    notes,
    resources,
    refreshSkills,
    refreshDimensions,
    refreshPeople,
    refreshInteractions,
    refreshTasks,
    refreshNotes,
    refreshResources,
  } = useStore()

  const [skillFilter, setSkillFilter] = useState<SkillFilter>('all')
  const [searchQ, setSearchQ] = useState('')
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null)
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null)
  const [peopleViewMode, setPeopleViewMode] = useState<'list' | 'graph'>('list')
  const peopleGraphSvgRef = useRef<SVGSVGElement | null>(null)

  const [skillDetail, setSkillDetail] = useState<SkillDetail | null>(null)
  const [loadingSkillDetail, setLoadingSkillDetail] = useState(false)
  const [savingSkill, setSavingSkill] = useState(false)

  const [showSkillForm, setShowSkillForm] = useState(false)
  const [creatingSkill, setCreatingSkill] = useState(false)
  const [skillForm, setSkillForm] = useState({
    name: '',
    description: '',
    dimension_id: '',
    target_hours: 20,
    status: 'active' as Skill['status'],
  })
  const [skillDraft, setSkillDraft] = useState({
    name: '',
    description: '',
    target_hours: 1,
    status: 'active' as Skill['status'],
  })

  const [gapData, setGapData] = useState<GapItem[]>([])
  const [gapLoading, setGapLoading] = useState(true)

  const [showPersonForm, setShowPersonForm] = useState(false)
  const [creatingPerson, setCreatingPerson] = useState(false)
  const [savingPerson, setSavingPerson] = useState(false)
  const [savingScores, setSavingScores] = useState(false)
  const [togglingNorthStar, setTogglingNorthStar] = useState(false)
  const [savingInteraction, setSavingInteraction] = useState(false)
  const [deletingInteractionId, setDeletingInteractionId] = useState<string | null>(null)
  const [personForm, setPersonForm] = useState({
    name: '',
    role: '',
    relation_type: 'knows' as Person['relation_type'],
    bio: '',
    avatar_color: AVATAR_COLORS[0],
    is_north_star: 0 as 0 | 1,
  })
  const [personDraft, setPersonDraft] = useState({
    role: '',
    relation_type: 'knows' as Person['relation_type'],
    bio: '',
  })
  const [scoreDraft, setScoreDraft] = useState<Record<string, number>>({})
  const [interactionForm, setInteractionForm] = useState({
    type: 'discuss' as Interaction['type'],
    content: '',
    learned: '',
  })

  const loadGapData = useCallback(async () => {
    setGapLoading(true)
    try {
      const radar = await api.skills.radar()
      setGapData(radar.dimensions || [])
    } catch {
      try {
        const analysis = await api.skills.gapAnalysis()
        setGapData(analysis.dimensions || [])
      } catch {
        setGapData([])
      }
    } finally {
      setGapLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([
      refreshSkills(),
      refreshDimensions(),
      refreshPeople(),
      refreshInteractions(),
      refreshTasks(),
      refreshNotes(),
      refreshResources(),
    ]).catch(() => {
      toast('Failed to load skills page.', 'error')
    })
    void loadGapData()
  }, [
    loadGapData,
    refreshDimensions,
    refreshInteractions,
    refreshNotes,
    refreshPeople,
    refreshResources,
    refreshSkills,
    refreshTasks,
  ])

  const dimensionsById = useMemo(() => {
    const map: Record<string, Dimension> = {}
    for (const item of dimensions) map[item.id] = item
    return map
  }, [dimensions])

  const filteredSkills = useMemo(() => {
    const query = searchQ.trim().toLowerCase()
    return skills.filter((skill) => {
      const dim = dimensionsById[skill.dimension_id]
      if (skillFilter !== 'all' && dim?.category !== skillFilter) return false
      if (query && !skill.name.toLowerCase().includes(query)) return false
      return true
    })
  }, [dimensionsById, searchQ, skillFilter, skills])

  const groupedSkills = useMemo(() => {
    const groups: Array<{ id: string; name: string; color: string; items: Skill[] }> = []
    const visibleDimensions = dimensions.filter((dim) => skillFilter === 'all' || dim.category === skillFilter)
    for (const dim of visibleDimensions) {
      const items = filteredSkills.filter((skill) => skill.dimension_id === dim.id)
      if (items.length > 0) groups.push({ id: dim.id, name: dim.name, color: dim.color, items })
    }
    const orphanSkills = filteredSkills.filter((skill) => !dimensionsById[skill.dimension_id])
    if (orphanSkills.length > 0) {
      groups.push({ id: 'unknown', name: 'Uncategorized', color: '#8B7E6E', items: orphanSkills })
    }
    return groups
  }, [dimensions, dimensionsById, filteredSkills, skillFilter])

  useEffect(() => {
    if (filteredSkills.length === 0) {
      setSelectedSkillId(null)
      return
    }
    if (!selectedSkillId || !filteredSkills.some((item) => item.id === selectedSkillId)) {
      setSelectedSkillId(filteredSkills[0].id)
    }
  }, [filteredSkills, selectedSkillId])

  const selectedSkill = useMemo(() => {
    if (!selectedSkillId) return null
    return skills.find((item) => item.id === selectedSkillId) || null
  }, [selectedSkillId, skills])

  useEffect(() => {
    if (!selectedSkill) return
    setSkillDraft({
      name: selectedSkill.name,
      description: selectedSkill.description || '',
      target_hours: Math.max(1, selectedSkill.target_hours || 1),
      status: selectedSkill.status,
    })
  }, [selectedSkill])

  useEffect(() => {
    if (!selectedSkillId) {
      setSkillDetail(null)
      return
    }
    let alive = true
    setLoadingSkillDetail(true)
    api.skills.details(selectedSkillId)
      .then((data) => {
        if (alive) setSkillDetail(data)
      })
      .catch(() => {
        if (alive) {
          setSkillDetail(null)
          toast('Failed to load skill details.', 'error')
        }
      })
      .finally(() => {
        if (alive) setLoadingSkillDetail(false)
      })
    return () => { alive = false }
  }, [selectedSkillId])

  const detailTasks = useMemo(() => {
    if (!selectedSkillId) return []
    if (skillDetail?.id === selectedSkillId) return skillDetail.tasks
    return tasks.filter((item) => item.skill_id === selectedSkillId)
  }, [selectedSkillId, skillDetail, tasks])

  const detailNotes = useMemo(() => {
    if (!selectedSkillId) return []
    if (skillDetail?.id === selectedSkillId) return skillDetail.notes
    return notes.filter((item) => item.linked_skill_id === selectedSkillId)
  }, [notes, selectedSkillId, skillDetail])

  const detailResources = useMemo(() => {
    if (!selectedSkillId) return []
    if (skillDetail?.id === selectedSkillId) return skillDetail.resources
    return resources.filter((item) => item.skill_id === selectedSkillId)
  }, [resources, selectedSkillId, skillDetail])

  const radarData = useMemo(() => {
    return gapData.map((item) => ({
      dimension: item.name,
      you: item.self_score,
      northStar: item.north_star_score,
      target: item.target_score,
    }))
  }, [gapData])

  const peopleWithContribution = useMemo(() => {
    const notesCountByPerson: Record<string, number> = {}
    for (const note of notes) {
      if (note.linked_person_id) notesCountByPerson[note.linked_person_id] = (notesCountByPerson[note.linked_person_id] || 0) + 1
    }
    const interactionsCountByPerson: Record<string, number> = {}
    for (const interaction of interactions) {
      interactionsCountByPerson[interaction.person_id] = (interactionsCountByPerson[interaction.person_id] || 0) + 1
    }
    return people
      .map((person) => {
        const linkedNotes = notesCountByPerson[person.id] || 0
        const interactionCount = interactionsCountByPerson[person.id] || 0
        return {
          person,
          linkedNotes,
          interactionCount,
          contribution: contributionScore(linkedNotes, interactionCount),
        }
      })
      .sort((a, b) => b.contribution - a.contribution || a.person.name.localeCompare(b.person.name))
  }, [interactions, notes, people])

  useEffect(() => {
    if (peopleWithContribution.length === 0) {
      setSelectedPersonId(null)
      return
    }
    if (!selectedPersonId || !peopleWithContribution.some((item) => item.person.id === selectedPersonId)) {
      setSelectedPersonId(peopleWithContribution[0].person.id)
    }
  }, [peopleWithContribution, selectedPersonId])

  const selectedPerson = useMemo(() => {
    if (!selectedPersonId) return null
    return people.find((item) => item.id === selectedPersonId) || null
  }, [people, selectedPersonId])

  useEffect(() => {
    if (!selectedPerson) return
    setPersonDraft({
      role: selectedPerson.role || '',
      relation_type: selectedPerson.relation_type,
      bio: selectedPerson.bio || '',
    })
    const personScores = new Map(selectedPerson.skills.map((item) => [item.dimension_id, item.score]))
    const initialScores: Record<string, number> = {}
    for (const dim of dimensions) initialScores[dim.id] = clampScore(personScores.get(dim.id) || 0)
    setScoreDraft(initialScores)
  }, [dimensions, selectedPerson])

  const selectedPersonInteractions = useMemo(() => {
    if (!selectedPerson) return []
    return interactions
      .filter((item) => item.person_id === selectedPerson.id)
      .sort((a, b) => new Date(b.interacted_at).getTime() - new Date(a.interacted_at).getTime())
  }, [interactions, selectedPerson])

  useEffect(() => {
    if (peopleViewMode !== 'graph') return
    const svgEl = peopleGraphSvgRef.current
    if (!svgEl) return

    const width = Math.max(svgEl.clientWidth, 320)
    const height = 350

    const nodes: PeopleGraphNode[] = people.map((person) => {
      const nameParts = person.name
        .split(/\s+/)
        .map((part) => part.trim())
        .filter(Boolean)
      const initials = nameParts
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') || person.name.slice(0, 1).toUpperCase()
      return {
        id: person.id,
        name: person.name,
        initials,
        avatarColor: person.avatar_color || '#5B8C5A',
        isNorthStar: person.is_north_star === 1,
      }
    })

    const peopleIdSet = new Set(nodes.map((node) => node.id))
    const interactingPeople = Array.from(new Set(interactions.map((item) => item.person_id))).filter((id) => peopleIdSet.has(id))
    const links: PeopleGraphLink[] = []
    const seenLinks = new Set<string>()
    for (let i = 0; i < interactingPeople.length; i += 1) {
      for (let j = i + 1; j < interactingPeople.length; j += 1) {
        const a = interactingPeople[i]
        const b = interactingPeople[j]
        const key = a < b ? `${a}::${b}` : `${b}::${a}`
        if (seenLinks.has(key)) continue
        seenLinks.add(key)
        links.push({ source: a, target: b, key })
      }
    }

    const svg = d3.select(svgEl)
    svg.selectAll('*').remove()
    svg.attr('viewBox', `0 0 ${width} ${height}`).attr('preserveAspectRatio', 'xMidYMid meet')

    const defs = svg.append('defs')
    const northStarGlow = defs
      .append('filter')
      .attr('id', 'skills-people-north-star-glow')
      .attr('x', '-60%')
      .attr('y', '-60%')
      .attr('width', '220%')
      .attr('height', '220%')
    northStarGlow.append('feGaussianBlur').attr('stdDeviation', 2.6).attr('result', 'northStarBlur')
    const glowMerge = northStarGlow.append('feMerge')
    glowMerge.append('feMergeNode').attr('in', 'northStarBlur')
    glowMerge.append('feMergeNode').attr('in', 'SourceGraphic')

    const textureLayer = svg.append('g').attr('opacity', 0.16)
    for (let i = 0; i < 26; i += 1) {
      textureLayer
        .append('circle')
        .attr('cx', (i * 97) % width)
        .attr('cy', (i * 53) % height)
        .attr('r', i % 5 === 0 ? 2 : 1.2)
        .attr('fill', '#FFF8EE')
    }

    const linkLayer = svg.append('g').attr('stroke-linecap', 'round')
    const nodeLayer = svg.append('g')

    const linkSelection = linkLayer
      .selectAll<SVGLineElement, PeopleGraphLink>('line')
      .data(links, (d) => d.key)
      .join('line')
      .attr('stroke', '#5B8C5A')
      .attr('stroke-opacity', 0.42)
      .attr('stroke-width', 1.8)
      .attr('stroke-dasharray', '5 5')

    const nodeSelection = nodeLayer
      .selectAll<SVGGElement, PeopleGraphNode>('g')
      .data(nodes, (d) => d.id)
      .join('g')
      .style('cursor', 'pointer')

    nodeSelection
      .filter((d) => d.isNorthStar)
      .append('circle')
      .attr('r', 28)
      .attr('fill', 'none')
      .attr('stroke', '#F59E0B')
      .attr('stroke-width', 2.4)
      .attr('stroke-opacity', 0.95)
      .style('filter', 'url(#skills-people-north-star-glow)')

    nodeSelection
      .append('circle')
      .attr('r', 22)
      .attr('fill', (d) => d.avatarColor)
      .attr('stroke', '#FFF8EE')
      .attr('stroke-width', 2.2)

    nodeSelection
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
      .attr('fill', '#FFF8EE')
      .attr('font-family', 'Georgia, "Times New Roman", serif')
      .attr('font-size', 12)
      .attr('font-weight', 700)
      .text((d) => d.initials)

    nodeSelection
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('y', 37)
      .attr('fill', '#FFF8EE')
      .attr('font-family', 'Georgia, "Times New Roman", serif')
      .attr('font-size', 12)
      .attr('font-weight', 600)
      .attr('paint-order', 'stroke')
      .attr('stroke', '#1A1625')
      .attr('stroke-width', 3)
      .attr('stroke-linejoin', 'round')
      .text((d) => d.name)

    nodeSelection.on('click', (_event, nodeDatum) => {
      setSelectedPersonId(nodeDatum.id)
      setPeopleViewMode('list')
    })

    const simulation = d3
      .forceSimulation(nodes)
      .force('link', d3.forceLink<PeopleGraphNode, PeopleGraphLink>(links).id((d) => d.id).distance(132).strength(0.25))
      .force('charge', d3.forceManyBody().strength(-260))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide<PeopleGraphNode>().radius(40))

    const dragBehavior = d3
      .drag<SVGGElement, PeopleGraphNode>()
      .on('start', (event, draggedNode) => {
        if (!event.active) simulation.alphaTarget(0.25).restart()
        draggedNode.fx = draggedNode.x
        draggedNode.fy = draggedNode.y
      })
      .on('drag', (event, draggedNode) => {
        draggedNode.fx = event.x
        draggedNode.fy = event.y
      })
      .on('end', (event, draggedNode) => {
        if (!event.active) simulation.alphaTarget(0)
        draggedNode.fx = null
        draggedNode.fy = null
      })

    nodeSelection.call(dragBehavior)

    const nodeX = (value: string | PeopleGraphNode) => (typeof value === 'string' ? width / 2 : (value.x ?? width / 2))
    const nodeY = (value: string | PeopleGraphNode) => (typeof value === 'string' ? height / 2 : (value.y ?? height / 2))

    simulation.on('tick', () => {
      linkSelection
        .attr('x1', (d) => nodeX(d.source))
        .attr('y1', (d) => nodeY(d.source))
        .attr('x2', (d) => nodeX(d.target))
        .attr('y2', (d) => nodeY(d.target))

      nodeSelection.attr('transform', (d) => {
        const clampedX = Math.max(36, Math.min(width - 36, d.x ?? width / 2))
        const clampedY = Math.max(36, Math.min(height - 42, d.y ?? height / 2))
        d.x = clampedX
        d.y = clampedY
        return `translate(${clampedX}, ${clampedY})`
      })
    })

    return () => {
      simulation.stop()
      svg.selectAll('*').remove()
    }
  }, [interactions, people, peopleViewMode])

  const createSkill = async () => {
    if (!skillForm.name.trim()) {
      toast('Skill name is required.', 'warning')
      return
    }
    if (!skillForm.dimension_id) {
      toast('Select a dimension.', 'warning')
      return
    }
    setCreatingSkill(true)
    try {
      const created = await api.skills.create({
        name: skillForm.name.trim(),
        description: skillForm.description.trim(),
        dimension_id: skillForm.dimension_id,
        target_hours: Math.max(1, skillForm.target_hours),
        status: skillForm.status,
      })
      await refreshSkills()
      setSelectedSkillId(created.id)
      setSkillForm({ name: '', description: '', dimension_id: '', target_hours: 20, status: 'active' })
      setShowSkillForm(false)
      toast('Skill created.', 'success')
    } catch {
      toast('Could not create skill.', 'error')
    } finally {
      setCreatingSkill(false)
    }
  }

  const saveSkill = async () => {
    if (!selectedSkill) return
    if (!skillDraft.name.trim()) {
      toast('Skill name is required.', 'warning')
      return
    }
    setSavingSkill(true)
    try {
      await api.skills.update(selectedSkill.id, {
        name: skillDraft.name.trim(),
        description: skillDraft.description.trim(),
        target_hours: Math.max(1, skillDraft.target_hours),
        status: skillDraft.status,
      })
      await refreshSkills()
      const details = await api.skills.details(selectedSkill.id)
      setSkillDetail(details)
      toast('Skill updated.', 'success')
    } catch {
      toast('Could not update skill.', 'error')
    } finally {
      setSavingSkill(false)
    }
  }

  const removeSkill = async () => {
    if (!selectedSkill) return
    if (!window.confirm('Delete this skill?')) return
    try {
      await api.skills.remove(selectedSkill.id)
      await Promise.all([refreshSkills(), refreshTasks(), refreshNotes(), refreshResources()])
      setSelectedSkillId(null)
      setSkillDetail(null)
      toast('Skill deleted.', 'success')
    } catch {
      toast('Could not delete skill.', 'error')
    }
  }

  const createPerson = async () => {
    if (!personForm.name.trim()) {
      toast('Person name is required.', 'warning')
      return
    }
    setCreatingPerson(true)
    try {
      const created = await api.people.create({
        name: personForm.name.trim(),
        role: personForm.role.trim(),
        relation_type: personForm.relation_type,
        bio: personForm.bio.trim(),
        avatar_color: personForm.avatar_color,
        is_north_star: personForm.is_north_star,
      })
      await refreshPeople()
      setSelectedPersonId(created.id)
      setPersonForm({
        name: '',
        role: '',
        relation_type: 'knows',
        bio: '',
        avatar_color: AVATAR_COLORS[0],
        is_north_star: 0,
      })
      setShowPersonForm(false)
      await loadGapData()
      toast('Person added.', 'success')
    } catch {
      toast('Could not add person.', 'error')
    } finally {
      setCreatingPerson(false)
    }
  }

  const savePerson = async () => {
    if (!selectedPerson) return
    setSavingPerson(true)
    try {
      await api.people.update(selectedPerson.id, {
        role: personDraft.role.trim(),
        relation_type: personDraft.relation_type,
        bio: personDraft.bio.trim(),
      })
      await refreshPeople()
      toast('Person updated.', 'success')
    } catch {
      toast('Could not update person.', 'error')
    } finally {
      setSavingPerson(false)
    }
  }

  const savePersonSkills = async () => {
    if (!selectedPerson) return
    setSavingScores(true)
    try {
      const scores = dimensions.map((dim) => ({
        dimension_id: dim.id,
        score: clampScore(scoreDraft[dim.id] || 0),
      }))
      await api.people.setSkills(selectedPerson.id, scores)
      await Promise.all([refreshPeople(), loadGapData()])
      toast('Person skills updated.', 'success')
    } catch {
      toast('Could not update person skills.', 'error')
    } finally {
      setSavingScores(false)
    }
  }

  const toggleNorthStar = async () => {
    if (!selectedPerson) return
    setTogglingNorthStar(true)
    try {
      await api.people.setNorthStar(selectedPerson.id)
      await Promise.all([refreshPeople(), loadGapData()])
      toast('North star updated.', 'success')
    } catch {
      toast('Could not update north star status.', 'error')
    } finally {
      setTogglingNorthStar(false)
    }
  }

  const removePerson = async () => {
    if (!selectedPerson) return
    if (!window.confirm('Delete this person?')) return
    try {
      await api.people.remove(selectedPerson.id)
      await Promise.all([refreshPeople(), refreshInteractions()])
      setSelectedPersonId(null)
      await loadGapData()
      toast('Person deleted.', 'success')
    } catch {
      toast('Could not delete person.', 'error')
    }
  }

  const createInteraction = async () => {
    if (!selectedPerson) return
    if (!interactionForm.content.trim()) {
      toast('Interaction content is required.', 'warning')
      return
    }
    setSavingInteraction(true)
    try {
      await api.interactions.create({
        person_id: selectedPerson.id,
        type: interactionForm.type,
        content: interactionForm.content.trim(),
        learned: interactionForm.learned.trim(),
      })
      await refreshInteractions()
      setInteractionForm({ type: 'discuss', content: '', learned: '' })
      toast('Interaction saved.', 'success')
    } catch {
      toast('Could not save interaction.', 'error')
    } finally {
      setSavingInteraction(false)
    }
  }

  const removeInteraction = async (interactionId: string) => {
    setDeletingInteractionId(interactionId)
    try {
      await api.interactions.remove(interactionId)
      await refreshInteractions()
      toast('Interaction deleted.', 'success')
    } catch {
      toast('Could not delete interaction.', 'error')
    } finally {
      setDeletingInteractionId(null)
    }
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div className="sketch-card p-4 md:p-5 bg-paper/95">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-3xl font-hand font-bold text-ink flex items-center gap-2"><IconTree className="w-7 h-7 text-primary" /> Skills</h2>
            <p className="text-sm font-body text-sketch-line mt-1">Track mastery by dimension, compare with your north star, and map support from people.</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <IconSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-sketch-line" />
              <input
                value={searchQ}
                onChange={(event) => setSearchQ(event.target.value)}
                placeholder="Search skills by name"
                className="input-field pl-9 !py-2 w-44 md:w-60 text-sm"
              />
            </div>
            <button type="button" onClick={() => setShowSkillForm((prev) => !prev)} className="btn-primary flex items-center gap-1.5 text-sm whitespace-nowrap">
              <IconPlus className="w-4 h-4" /> New Skill
            </button>
            <button type="button" onClick={() => setShowPersonForm((prev) => !prev)} className="btn-ghost flex items-center gap-1.5 text-sm whitespace-nowrap">
              <IconUser className="w-4 h-4" /> Add Person
            </button>
          </div>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {SKILL_FILTERS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSkillFilter(tab.key)}
              className={`flex-shrink-0 px-4 py-1.5 text-sm font-hand font-bold border-2 transition-all ${skillFilter === tab.key ? 'bg-primary text-white border-primary-dark shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
              style={{ borderRadius: '8px 3px 8px 3px' }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {showSkillForm && (
        <div className="sketch-card p-4 md:p-5 bg-paper/95 space-y-3">
          <h3 className="font-hand font-bold text-lg text-ink">Create Skill</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="label-text">Name</p>
              <input value={skillForm.name} onChange={(event) => setSkillForm((prev) => ({ ...prev, name: event.target.value }))} className="input-field" placeholder="e.g. Distributed Systems" />
            </div>
            <div>
              <p className="label-text">Dimension</p>
              <select value={skillForm.dimension_id} onChange={(event) => setSkillForm((prev) => ({ ...prev, dimension_id: event.target.value }))} className="input-field">
                <option value="">Select...</option>
                {dimensions.map((dim) => <option key={dim.id} value={dim.id}>{dim.name}</option>)}
              </select>
            </div>
            <div>
              <p className="label-text">Target Hours</p>
              <input
                type="number"
                min={1}
                value={skillForm.target_hours}
                onChange={(event) => setSkillForm((prev) => ({ ...prev, target_hours: Math.max(1, Number(event.target.value) || 1) }))}
                className="input-field"
              />
            </div>
            <div>
              <p className="label-text">Status</p>
              <select value={skillForm.status} onChange={(event) => setSkillForm((prev) => ({ ...prev, status: event.target.value as Skill['status'] }))} className="input-field">
                <option value="active">active</option>
                <option value="completed">completed</option>
                <option value="paused">paused</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <p className="label-text">Description</p>
              <textarea value={skillForm.description} onChange={(event) => setSkillForm((prev) => ({ ...prev, description: event.target.value }))} className="input-field min-h-[80px] resize-y" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={createSkill} disabled={creatingSkill} className="btn-primary text-sm flex items-center gap-2">{creatingSkill && <IconLoader className="w-4 h-4" />} Create</button>
            <button type="button" onClick={() => setShowSkillForm(false)} className="btn-ghost text-sm">Cancel</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-4 items-start">
        <div className="space-y-4">
          {groupedSkills.length === 0 && (
            <div className="sketch-card p-10 text-center bg-paper/95">
              <div className="mx-auto w-28 h-28 mb-4 border-2 border-sketch-border bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px', boxShadow: '3px 3px 0px #C4B5A0' }}>
                <IconTree className="w-14 h-14 text-primary" />
              </div>
              <h3 className="font-hand text-2xl text-ink">No matching skills</h3>
              <p className="text-sm text-sketch-line font-body mt-2">Try another keyword or create your first skill.</p>
            </div>
          )}

          {groupedSkills.map((group) => (
            <div key={group.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: group.color }} />
                <h3 className="font-hand font-bold text-lg text-ink">{group.name}</h3>
                <span className="text-xs text-sketch-line font-body">{group.items.length}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.items.map((skill) => {
                  const progress = skillProgress(skill)
                  const active = selectedSkillId === skill.id
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() => setSelectedSkillId(skill.id)}
                      className={`sketch-card p-4 bg-paper/95 text-left w-full transition-all ${active ? 'border-primary shadow-[3px_3px_0px_#5B8C5A]' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-hand font-bold text-ink text-base leading-tight">{skill.name}</h4>
                        <span className={`badge text-[10px] ${skill.status === 'completed' ? 'bg-primary/10 text-primary border-primary/40' : skill.status === 'paused' ? 'bg-gold/10 text-gold border-gold/40' : 'bg-fresh-50 text-sketch-line border-sketch-faint'}`}>
                          {skill.status}
                        </span>
                      </div>
                      <p className="text-xs text-sketch-line font-body mt-1 line-clamp-2">{skill.description || 'No description yet.'}</p>
                      <div className="mt-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-body text-sketch-line">{skill.accumulated_hours.toFixed(1)}h / {skill.target_hours}h</span>
                          <span className="text-xs font-hand font-bold text-ink">{progress}%</span>
                        </div>
                        <div className="w-full h-2 bg-sketch-faint overflow-hidden" style={{ borderRadius: '6px 2px 6px 2px' }}>
                          <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="sketch-card p-4 md:p-5 bg-paper/95 xl:sticky xl:top-24 space-y-3">
          <h3 className="font-hand font-bold text-lg text-ink">Skill Detail</h3>
          {!selectedSkill && <p className="text-sm text-sketch-line font-body">Select a skill to view tasks, notes, and resources.</p>}

          {selectedSkill && (
            <>
              <div className="space-y-2">
                <p className="label-text">Name</p>
                <input value={skillDraft.name} onChange={(event) => setSkillDraft((prev) => ({ ...prev, name: event.target.value }))} className="input-field" />
                <p className="label-text">Description</p>
                <textarea value={skillDraft.description} onChange={(event) => setSkillDraft((prev) => ({ ...prev, description: event.target.value }))} className="input-field min-h-[70px] resize-y" />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="label-text">Target Hours</p>
                    <input
                      type="number"
                      min={1}
                      value={skillDraft.target_hours}
                      onChange={(event) => setSkillDraft((prev) => ({ ...prev, target_hours: Math.max(1, Number(event.target.value) || 1) }))}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <p className="label-text">Status</p>
                    <select value={skillDraft.status} onChange={(event) => setSkillDraft((prev) => ({ ...prev, status: event.target.value as Skill['status'] }))} className="input-field">
                      <option value="active">active</option>
                      <option value="completed">completed</option>
                      <option value="paused">paused</option>
                    </select>
                  </div>
                </div>
                <div className="text-xs text-sketch-line font-body">
                  Dimension: <span className="font-hand font-bold text-ink">{dimensionsById[selectedSkill.dimension_id]?.name || 'Uncategorized'}</span>
                </div>
                <div className="text-xs text-sketch-line font-body">
                  Progress: <span className="font-hand font-bold text-ink">{skillProgress(selectedSkill)}%</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={saveSkill} disabled={savingSkill} className="btn-primary text-sm flex items-center gap-2">{savingSkill && <IconLoader className="w-4 h-4" />} Save</button>
                  <button type="button" onClick={removeSkill} className="btn-ghost text-sm text-rose flex items-center gap-1.5"><IconTrash className="w-4 h-4" /> Delete</button>
                </div>
              </div>

              {loadingSkillDetail && <div className="flex items-center gap-2 text-sm text-sketch-line"><IconLoader className="w-4 h-4" /> Loading detail...</div>}

              {!loadingSkillDetail && (
                <>
                  <div>
                    <p className="label-text mb-1">Tasks ({detailTasks.length})</p>
                    <div className="space-y-1">
                      {detailTasks.length === 0 && <p className="text-xs text-sketch-line italic">No linked tasks.</p>}
                      {detailTasks.slice(0, 8).map((task) => (
                        <div key={task.id} className="flex items-center gap-2 text-sm bg-paper/60 border border-sketch-faint px-2 py-1.5" style={{ borderRadius: '8px 3px 8px 3px' }}>
                          <IconCheck className={`w-3.5 h-3.5 ${task.status === 'done' ? 'text-primary' : 'text-sketch-faint'}`} />
                          <span className={`font-body flex-1 ${task.status === 'done' ? 'line-through text-sketch-line' : 'text-ink'}`}>{task.title}</span>
                          <span className="text-[11px] text-sketch-line">{task.est_minutes}m</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="label-text mb-1">Notes ({detailNotes.length})</p>
                    <div className="space-y-1">
                      {detailNotes.length === 0 && <p className="text-xs text-sketch-line italic">No linked notes.</p>}
                      {detailNotes.slice(0, 6).map((note) => (
                        <div key={note.id} className="bg-paper/60 border border-sketch-faint px-2 py-1.5" style={{ borderRadius: '8px 3px 8px 3px' }}>
                          <p className="text-sm font-hand font-bold text-ink">{note.title}</p>
                          <p className="text-[11px] text-sketch-line">{note.category}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="label-text mb-1">Resources ({detailResources.length})</p>
                    <div className="space-y-1">
                      {detailResources.length === 0 && <p className="text-xs text-sketch-line italic">No linked resources.</p>}
                      {detailResources.slice(0, 6).map((resource) => (
                        <a
                          key={resource.id}
                          href={resource.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block bg-paper/60 border border-sketch-faint px-2 py-1.5 hover:border-primary"
                          style={{ borderRadius: '8px 3px 8px 3px' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-hand font-bold text-ink line-clamp-1">{resource.title}</p>
                            <IconExternalLink className="w-3.5 h-3.5 text-primary" />
                          </div>
                          <p className="text-[11px] text-sketch-line line-clamp-1">{resource.source || 'Link'}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div className="sketch-card p-4 md:p-5 bg-paper/95">
        <h3 className="font-hand font-bold text-lg text-ink mb-3 flex items-center gap-2"><IconTarget className="w-5 h-5 text-primary" /> Gap Analysis Radar</h3>
        {gapLoading && <div className="flex items-center gap-2 text-sm text-sketch-line"><IconLoader className="w-4 h-4" /> Loading radar...</div>}
        {!gapLoading && radarData.length === 0 && <p className="text-sm text-sketch-line">No radar data yet.</p>}
        {!gapLoading && radarData.length > 0 && (
          <>
            <ResponsiveContainer width="100%" height={300}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="#C4B5A0" />
                <PolarAngleAxis dataKey="dimension" tick={{ fill: '#2D2B2A', fontSize: 11, fontFamily: 'Georgia' }} />
                <Radar name="You" dataKey="you" stroke="#5B8C5A" fill="#5B8C5A" fillOpacity={0.32} />
                <Radar name="North Star" dataKey="northStar" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.22} />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
            <div className="mt-2 flex flex-wrap gap-2">
              {gapData
                .filter((item) => item.gap > 0)
                .sort((a, b) => b.gap - a.gap)
                .slice(0, 4)
                .map((item) => (
                  <span key={item.dimension_id} className="badge bg-rose/10 text-rose border-rose/40 text-xs">{item.name}: -{item.gap.toFixed(1)}</span>
                ))}
            </div>
          </>
        )}
      </div>

      {showPersonForm && (
        <div className="sketch-card p-4 md:p-5 bg-paper/95 space-y-3">
          <h3 className="font-hand font-bold text-lg text-ink">Add Person</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="label-text">Name</p>
              <input value={personForm.name} onChange={(event) => setPersonForm((prev) => ({ ...prev, name: event.target.value }))} className="input-field" />
            </div>
            <div>
              <p className="label-text">Role</p>
              <input value={personForm.role} onChange={(event) => setPersonForm((prev) => ({ ...prev, role: event.target.value }))} className="input-field" />
            </div>
            <div>
              <p className="label-text">Relation</p>
              <select value={personForm.relation_type} onChange={(event) => setPersonForm((prev) => ({ ...prev, relation_type: event.target.value as Person['relation_type'] }))} className="input-field">
                {RELATION_TYPES.map((item) => <option key={item} value={item}>{relationLabel(item)}</option>)}
              </select>
            </div>
            <div>
              <p className="label-text">North Star</p>
              <select
                value={personForm.is_north_star}
                onChange={(event) => setPersonForm((prev) => ({ ...prev, is_north_star: Number(event.target.value) === 1 ? 1 : 0 }))}
                className="input-field"
              >
                <option value={0}>No</option>
                <option value={1}>Yes</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <p className="label-text">Avatar Color</p>
              <div className="flex gap-2 mt-1">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setPersonForm((prev) => ({ ...prev, avatar_color: color }))}
                    className={`w-8 h-8 rounded-full border-2 transition-all ${personForm.avatar_color === color ? 'border-ink scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <p className="label-text">Bio</p>
              <textarea value={personForm.bio} onChange={(event) => setPersonForm((prev) => ({ ...prev, bio: event.target.value }))} className="input-field min-h-[70px] resize-y" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={createPerson} disabled={creatingPerson} className="btn-primary text-sm flex items-center gap-2">{creatingPerson && <IconLoader className="w-4 h-4" />} Add</button>
            <button type="button" onClick={() => setShowPersonForm(false)} className="btn-ghost text-sm">Cancel</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.2fr] gap-4 items-start">
        <div className="sketch-card p-4 md:p-5 bg-paper/95 space-y-3">
          <h3 className="font-hand font-bold text-lg text-ink">People</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPeopleViewMode('list')}
              className={`px-3 py-1 text-xs font-hand font-bold border-2 transition-all ${peopleViewMode === 'list' ? 'bg-primary text-white border-[#3D6B3C] shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
              style={{ borderRadius: '8px 3px 8px 3px' }}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => setPeopleViewMode('graph')}
              className={`px-3 py-1 text-xs font-hand font-bold border-2 transition-all ${peopleViewMode === 'graph' ? 'bg-primary text-white border-[#3D6B3C] shadow-[2px_2px_0px_#3D6B3C]' : 'bg-paper border-sketch-faint text-sketch-line hover:border-sketch-border'}`}
              style={{ borderRadius: '4px 8px 4px 8px' }}
            >
              Graph
            </button>
          </div>

          {peopleViewMode === 'list' && (
            <>
              {peopleWithContribution.length === 0 && <p className="text-sm text-sketch-line">No people yet. Add mentors and collaborators.</p>}
              {peopleWithContribution.map(({ person, linkedNotes, interactionCount, contribution }) => {
                const active = selectedPersonId === person.id
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelectedPersonId(person.id)}
                    className={`w-full text-left border-2 px-3 py-2 bg-paper/70 transition-all ${active ? 'border-primary shadow-[2px_2px_0px_#5B8C5A]' : 'border-sketch-faint hover:border-sketch-border'}`}
                    style={{ borderRadius: '10px 4px 10px 4px' }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-hand font-bold text-base" style={{ backgroundColor: person.avatar_color || '#5B8C5A' }}>
                        {person.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-hand font-bold text-ink truncate">{person.name}</p>
                          {person.is_north_star === 1 && <span className="badge bg-gold/10 text-gold border-gold/40 text-[10px] flex items-center gap-1"><IconStar className="w-3 h-3" /> North Star</span>}
                        </div>
                        <p className="text-xs text-sketch-line font-body truncate">{person.role || 'No role set'}</p>
                        <div className="flex items-center gap-2 mt-1 text-[11px]">
                          <span className="badge bg-fresh-50 text-sketch-line border-sketch-faint">{relationLabel(person.relation_type)}</span>
                          <span className="text-accent font-hand font-bold">Contribution {contribution}</span>
                        </div>
                        <div className="text-[10px] text-sketch-line font-body mt-1">{linkedNotes} notes · {interactionCount} interactions</div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </>
          )}

          {peopleViewMode === 'graph' && (
            <div
              className="border-2 border-sketch-line/60 overflow-hidden"
              style={{
                height: '350px',
                borderRadius: '12px 4px 12px 4px',
                backgroundColor: '#1A1625',
                boxShadow: 'inset 0 0 0 1px rgba(245, 158, 11, 0.18)',
              }}
            >
              {people.length === 0 ? (
                <div className="h-full w-full flex items-center justify-center text-sm font-body" style={{ color: '#FFF8EE' }}>
                  No people yet. Add mentors and collaborators.
                </div>
              ) : (
                <svg ref={peopleGraphSvgRef} className="w-full h-full" />
              )}
            </div>
          )}
        </div>

        <div className="sketch-card p-4 md:p-5 bg-paper/95 space-y-4">
          <h3 className="font-hand font-bold text-lg text-ink">Person Card</h3>
          {!selectedPerson && <p className="text-sm text-sketch-line">Select a person to view details.</p>}

          {selectedPerson && (
            <>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-hand font-bold text-lg" style={{ backgroundColor: selectedPerson.avatar_color || '#5B8C5A' }}>
                  {selectedPerson.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-hand font-bold text-xl text-ink truncate">{selectedPerson.name}</p>
                  <p className="text-xs text-sketch-line font-body truncate">{selectedPerson.role || 'No role set'}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <p className="label-text">Role</p>
                  <input value={personDraft.role} onChange={(event) => setPersonDraft((prev) => ({ ...prev, role: event.target.value }))} className="input-field" />
                </div>
                <div>
                  <p className="label-text">Relation</p>
                  <select value={personDraft.relation_type} onChange={(event) => setPersonDraft((prev) => ({ ...prev, relation_type: event.target.value as Person['relation_type'] }))} className="input-field">
                    {RELATION_TYPES.map((item) => <option key={item} value={item}>{relationLabel(item)}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <p className="label-text">Bio</p>
                  <textarea value={personDraft.bio} onChange={(event) => setPersonDraft((prev) => ({ ...prev, bio: event.target.value }))} className="input-field min-h-[70px] resize-y" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={savePerson} disabled={savingPerson} className="btn-primary text-sm flex items-center gap-2">{savingPerson && <IconLoader className="w-4 h-4" />} Save Profile</button>
                <button type="button" onClick={toggleNorthStar} disabled={togglingNorthStar} className="btn-ghost text-sm flex items-center gap-1.5">{togglingNorthStar ? <IconLoader className="w-4 h-4" /> : <IconStar className="w-4 h-4" />} {selectedPerson.is_north_star === 1 ? 'Unset North Star' : 'Set North Star'}</button>
                <button type="button" onClick={removePerson} className="btn-ghost text-sm text-rose flex items-center gap-1.5"><IconTrash className="w-4 h-4" /> Delete</button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="label-text">Skills by Dimension</p>
                  <button type="button" onClick={savePersonSkills} disabled={savingScores} className="btn-ghost text-xs">{savingScores ? 'Saving...' : 'Save Scores'}</button>
                </div>
                <div className="space-y-1.5">
                  {dimensions.map((dim) => (
                    <div key={dim.id} className="grid grid-cols-[1fr_auto] gap-2 items-center bg-paper/60 border border-sketch-faint px-2 py-1.5" style={{ borderRadius: '8px 3px 8px 3px' }}>
                      <div>
                        <p className="text-sm font-hand font-bold text-ink">{dim.name}</p>
                        <div className="w-full h-1.5 bg-sketch-faint overflow-hidden" style={{ borderRadius: '6px 2px 6px 2px' }}>
                          <div className="h-full" style={{ width: `${(clampScore(scoreDraft[dim.id] || 0) / 5) * 100}%`, backgroundColor: dim.color || '#5B8C5A' }} />
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={5}
                        step={0.1}
                        value={scoreDraft[dim.id] ?? 0}
                        onChange={(event) => setScoreDraft((prev) => ({ ...prev, [dim.id]: clampScore(Number(event.target.value)) }))}
                        className="input-field !py-1 !px-2 w-16 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="label-text">Interactions</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select value={interactionForm.type} onChange={(event) => setInteractionForm((prev) => ({ ...prev, type: event.target.value as Interaction['type'] }))} className="input-field text-sm">
                    <option value="discuss">discuss</option>
                    <option value="consult">consult</option>
                    <option value="collaborate">collaborate</option>
                    <option value="social">social</option>
                  </select>
                  <input value={interactionForm.content} onChange={(event) => setInteractionForm((prev) => ({ ...prev, content: event.target.value }))} className="input-field text-sm md:col-span-2" placeholder="What happened?" />
                  <input value={interactionForm.learned} onChange={(event) => setInteractionForm((prev) => ({ ...prev, learned: event.target.value }))} className="input-field text-sm md:col-span-2" placeholder="What did you learn?" />
                  <button type="button" onClick={createInteraction} disabled={savingInteraction} className="btn-primary text-sm">{savingInteraction ? 'Saving...' : 'Add Interaction'}</button>
                </div>

                <div className="space-y-1.5">
                  {selectedPersonInteractions.length === 0 && <p className="text-xs text-sketch-line italic">No interactions yet.</p>}
                  {selectedPersonInteractions.slice(0, 12).map((interaction) => (
                    <div key={interaction.id} className="bg-paper/60 border border-sketch-faint px-3 py-2" style={{ borderRadius: '8px 3px 8px 3px' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="badge text-[10px] bg-accent/10 text-accent border-accent/30">{interaction.type}</span>
                        <span className="text-[10px] text-sketch-line">{formatDate(interaction.interacted_at)}</span>
                      </div>
                      <p className="text-sm font-body text-ink mt-1">{interaction.content}</p>
                      {interaction.learned && <p className="text-xs font-body text-primary mt-1">Learned: {interaction.learned}</p>}
                      <button
                        type="button"
                        onClick={() => removeInteraction(interaction.id)}
                        disabled={deletingInteractionId === interaction.id}
                        className="btn-ghost text-xs text-rose mt-2"
                      >
                        {deletingInteractionId === interaction.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
