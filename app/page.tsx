'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  HiHome,
  HiClipboardDocumentList,
  HiCalendarDays,
  HiCog6Tooth,
  HiPlus,
  HiMagnifyingGlass,
  HiXMark,
  HiBars3,
  HiChevronLeft,
  HiChevronRight,
  HiArrowPath,
  HiCheck,
  HiTrash,
  HiBellAlert,
  HiClock,
  HiTag,
  HiArrowsUpDown,
  HiSun,
  HiMoon,
  HiExclamationTriangle,
  HiInformationCircle,
  HiBell,
  HiUserCircle,
  HiFunnel,
} from 'react-icons/hi2'
import { RiDraggable } from 'react-icons/ri'
import { BiRepeat } from 'react-icons/bi'

// ─── Agent IDs ───
const TASK_AGENT_ID = '699962b32361782dde9da346'
const CALENDAR_AGENT_ID = '699962b40fc64800c899bb62'

// ─── Types ───
interface Task {
  id: string
  title: string
  priority: 'high' | 'medium' | 'low'
  dueDate: string | null
  category: string
  estimatedTime: string | null
  completed: boolean
  createdAt: string
  order: number
}

interface CalendarEvent {
  id: string
  title: string
  date: string
  startTime: string
  endTime: string | null
  recurrence: 'none' | 'daily' | 'weekly' | 'weekdays' | 'monthly' | 'yearly'
  reminderMinutes: number
  category: string
  attendees: string[] | null
  createdAt: string
}

interface ReminderAlert {
  id: string
  eventTitle: string
  message: string
  timestamp: number
}

type ActiveSection = 'dashboard' | 'tasks' | 'calendar' | 'settings'
type SortBy = 'priority' | 'dueDate' | 'createdAt'

// ─── Helpers ───
function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

function formatDate(d: string | null): string {
  if (!d) return 'No date'
  try {
    const date = new Date(d + 'T00:00:00')
    if (isNaN(date.getTime())) return d
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return d
  }
}

function formatTime(t: string): string {
  if (!t) return ''
  try {
    const [h, m] = t.split(':').map(Number)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 || 12
    return `${hour}:${String(m).padStart(2, '0')} ${ampm}`
  } catch {
    return t
  }
}

function getCountdown(dateStr: string, timeStr: string): string {
  try {
    const eventDate = new Date(`${dateStr}T${timeStr}:00`)
    const now = new Date()
    const diff = eventDate.getTime() - now.getTime()
    if (diff < 0) return 'Past'
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    if (days > 0) return `in ${days}d ${hours}h`
    if (hours > 0) return `in ${hours}h ${mins}m`
    return `in ${mins}m`
  } catch {
    return ''
  }
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay()
}

const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 }
const PRIORITY_COLORS: Record<string, string> = {
  high: 'bg-red-500/20 text-red-400 border-red-500/30',
  medium: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  low: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
}

const CATEGORY_COLORS: Record<string, string> = {
  Work: 'bg-blue-500/20 text-blue-400',
  Study: 'bg-purple-500/20 text-purple-400',
  Personal: 'bg-teal-500/20 text-teal-400',
  Others: 'bg-gray-500/20 text-gray-400',
}

const DEFAULT_CATEGORIES = ['Work', 'Study', 'Personal', 'Others']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// ─── Main Component ───
export default function Page() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [tasks, setTasks] = useState<Task[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [completionFilter, setCompletionFilter] = useState<'all' | 'active' | 'completed'>('all')
  const [sortBy, setSortBy] = useState<SortBy>('priority')
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [taskInput, setTaskInput] = useState('')
  const [taskLoading, setTaskLoading] = useState(false)
  const [taskPreview, setTaskPreview] = useState<any>(null)
  const [taskError, setTaskError] = useState('')
  const [eventModalOpen, setEventModalOpen] = useState(false)
  const [eventInput, setEventInput] = useState('')
  const [eventLoading, setEventLoading] = useState(false)
  const [eventPreview, setEventPreview] = useState<any>(null)
  const [eventError, setEventError] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null)
  const [eventDetailOpen, setEventDetailOpen] = useState(false)
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth())
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [quickAddInput, setQuickAddInput] = useState('')
  const [quickAddLoading, setQuickAddLoading] = useState(false)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [alerts, setAlerts] = useState<ReminderAlert[]>([])
  const [notificationsEnabled, setNotificationsEnabled] = useState(false)
  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState(15)
  const reminderTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const [darkMode, setDarkMode] = useState(true)
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  const showStatus = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setStatusMessage({ type, text })
    setTimeout(() => setStatusMessage(null), 4000)
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        setNotificationsEnabled(true)
      }
    }
  }, [])

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission()
      setNotificationsEnabled(perm === 'granted')
    }
  }, [])

  const scheduleReminder = useCallback((event: CalendarEvent) => {
    try {
      const eventDateTime = new Date(`${event.date}T${event.startTime}:00`)
      const reminderTime = eventDateTime.getTime() - event.reminderMinutes * 60 * 1000
      const now = Date.now()
      const delay = reminderTime - now
      if (delay > 0) {
        const existingTimer = reminderTimers.current.get(event.id)
        if (existingTimer) clearTimeout(existingTimer)
        const timer = setTimeout(() => {
          const alert: ReminderAlert = {
            id: genId(),
            eventTitle: event.title,
            message: `Reminder: "${event.title}" starts in ${event.reminderMinutes} minutes!`,
            timestamp: Date.now(),
          }
          setAlerts(prev => [alert, ...prev])
          if (notificationsEnabled && typeof window !== 'undefined' && 'Notification' in window) {
            try {
              new Notification('Event Reminder', {
                body: `"${event.title}" starts in ${event.reminderMinutes} minutes!`,
              })
            } catch {}
          }
        }, delay)
        reminderTimers.current.set(event.id, timer)
      }
    } catch {}
  }, [notificationsEnabled])

  useEffect(() => {
    events.forEach(event => scheduleReminder(event))
    return () => {
      reminderTimers.current.forEach(timer => clearTimeout(timer))
    }
  }, [events, scheduleReminder])

  // ─── Agent Calls ───
  const parseTaskWithAgent = useCallback(async (input: string) => {
    try {
      const result = await callAIAgent(input, TASK_AGENT_ID)
      if (result.success && result.response?.result) {
        const data = result.response.result
        if (data && data.task) {
          return { task: data.task, message: data.message || '' }
        }
        if (data && Array.isArray(data.tasks) && data.tasks.length > 0) {
          return { tasks: data.tasks, message: data.message || '' }
        }
        if (data && data.message) {
          return { message: data.message }
        }
        return { error: 'Could not parse task from response' }
      }
      return { error: result.error || 'Failed to parse task' }
    } catch (e: any) {
      return { error: e.message || 'Network error' }
    }
  }, [])

  const parseEventWithAgent = useCallback(async (input: string) => {
    try {
      const result = await callAIAgent(input, CALENDAR_AGENT_ID)
      if (result.success && result.response?.result) {
        const data = result.response.result
        if (data && data.event) {
          return { event: data.event, message: data.message || '' }
        }
        if (data && Array.isArray(data.events) && data.events.length > 0) {
          return { events: data.events, message: data.message || '' }
        }
        if (data && data.message) {
          return { message: data.message, countdown: data.countdown, freeSlots: data.freeSlots }
        }
        return { error: 'Could not parse event from response' }
      }
      return { error: result.error || 'Failed to parse event' }
    } catch (e: any) {
      return { error: e.message || 'Network error' }
    }
  }, [])

  // ─── Confirm Add ───
  const confirmAddTask = useCallback((parsedTask: any) => {
    const newTask: Task = {
      id: genId(),
      title: parsedTask.title || 'Untitled Task',
      priority: ['high', 'medium', 'low'].includes(parsedTask.priority) ? parsedTask.priority : 'medium',
      dueDate: parsedTask.dueDate || null,
      category: parsedTask.category || 'Others',
      estimatedTime: parsedTask.estimatedTime || null,
      completed: false,
      createdAt: new Date().toISOString(),
      order: tasks.length,
    }
    setTasks(prev => [...prev, newTask])
    showStatus('success', `Task "${newTask.title}" added`)
    setTaskModalOpen(false)
    setTaskPreview(null)
    setTaskInput('')
  }, [tasks.length, showStatus])

  const confirmAddEvent = useCallback((parsedEvent: any) => {
    const newEvent: CalendarEvent = {
      id: genId(),
      title: parsedEvent.title || 'Untitled Event',
      date: parsedEvent.date || new Date().toISOString().split('T')[0],
      startTime: parsedEvent.startTime || '09:00',
      endTime: parsedEvent.endTime || null,
      recurrence: parsedEvent.recurrence || 'none',
      reminderMinutes: typeof parsedEvent.reminderMinutes === 'number' ? parsedEvent.reminderMinutes : defaultReminderMinutes,
      category: parsedEvent.category || 'Others',
      attendees: Array.isArray(parsedEvent.attendees) ? parsedEvent.attendees : null,
      createdAt: new Date().toISOString(),
    }
    setEvents(prev => [...prev, newEvent])
    scheduleReminder(newEvent)
    showStatus('success', `Event "${newEvent.title}" added`)
    setEventModalOpen(false)
    setEventPreview(null)
    setEventInput('')
  }, [defaultReminderMinutes, scheduleReminder, showStatus])

  // ─── Quick Add ───
  const handleQuickAdd = useCallback(async () => {
    if (!quickAddInput.trim()) return
    setQuickAddLoading(true)
    const result = await parseTaskWithAgent(quickAddInput)
    if (result.task) {
      confirmAddTask(result.task)
    } else if (result.error) {
      showStatus('error', result.error)
    } else {
      showStatus('info', result.message || 'Could not understand input')
    }
    setQuickAddInput('')
    setQuickAddLoading(false)
  }, [quickAddInput, parseTaskWithAgent, confirmAddTask, showStatus])

  const handleParseTask = useCallback(async () => {
    if (!taskInput.trim()) { setTaskError('Please enter a task description'); return }
    setTaskLoading(true)
    setTaskError('')
    const result = await parseTaskWithAgent(taskInput)
    if (result.task) { setTaskPreview(result.task) }
    else if (result.tasks) { setTaskPreview(result.tasks[0]) }
    else { setTaskError(result.error || result.message || 'Could not parse task. Please try again.') }
    setTaskLoading(false)
  }, [taskInput, parseTaskWithAgent])

  const handleParseEvent = useCallback(async () => {
    if (!eventInput.trim()) { setEventError('Please enter an event description'); return }
    setEventLoading(true)
    setEventError('')
    const result = await parseEventWithAgent(eventInput)
    if (result.event) { setEventPreview(result.event) }
    else if (result.events) { setEventPreview(result.events[0]) }
    else { setEventError(result.error || result.message || 'Could not parse event. Please try again.') }
    setEventLoading(false)
  }, [eventInput, parseEventWithAgent])

  const deleteTask = useCallback((id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id))
    showStatus('info', 'Task deleted')
  }, [showStatus])

  const deleteEvent = useCallback((id: string) => {
    const timer = reminderTimers.current.get(id)
    if (timer) { clearTimeout(timer); reminderTimers.current.delete(id) }
    setEvents(prev => prev.filter(e => e.id !== id))
    setEventDetailOpen(false)
    setSelectedEvent(null)
    showStatus('info', 'Event deleted')
  }, [showStatus])

  const toggleTask = useCallback((id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t))
  }, [])

  // ─── Drag & Drop ───
  const handleDragStart = useCallback((id: string) => { setDraggedTaskId(id) }, [])
  const handleDragOver = useCallback((e: React.DragEvent) => { e.preventDefault() }, [])
  const handleDrop = useCallback((targetId: string) => {
    if (!draggedTaskId || draggedTaskId === targetId) return
    setTasks(prev => {
      const items = [...prev]
      const dragIdx = items.findIndex(t => t.id === draggedTaskId)
      const dropIdx = items.findIndex(t => t.id === targetId)
      if (dragIdx === -1 || dropIdx === -1) return prev
      const [dragged] = items.splice(dragIdx, 1)
      items.splice(dropIdx, 0, dragged)
      return items.map((t, i) => ({ ...t, order: i }))
    })
    setDraggedTaskId(null)
  }, [draggedTaskId])

  // ─── Filtered Data ───
  const filteredTasks = useMemo(() => {
    let filtered = [...tasks]
    if (categoryFilter !== 'All') filtered = filtered.filter(t => t.category === categoryFilter)
    if (completionFilter === 'active') filtered = filtered.filter(t => !t.completed)
    else if (completionFilter === 'completed') filtered = filtered.filter(t => t.completed)
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(t => t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
    }
    filtered.sort((a, b) => {
      if (sortBy === 'priority') return (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1)
      if (sortBy === 'dueDate') { if (!a.dueDate) return 1; if (!b.dueDate) return -1; return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime() }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
    return filtered
  }, [tasks, categoryFilter, completionFilter, sortBy, searchQuery])

  const todayTasks = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    let filtered = tasks.filter(t => !t.completed && (t.dueDate === today || !t.dueDate))
    if (categoryFilter !== 'All') filtered = filtered.filter(t => t.category === categoryFilter)
    return filtered.sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1))
  }, [tasks, categoryFilter])

  const upcomingEvents = useMemo(() => {
    const now = new Date()
    return events
      .filter(e => { try { return new Date(`${e.date}T${e.startTime}:00`) >= now } catch { return false } })
      .sort((a, b) => new Date(`${a.date}T${a.startTime}:00`).getTime() - new Date(`${b.date}T${b.startTime}:00`).getTime())
      .slice(0, 5)
  }, [events])

  const getEventsOnDay = useCallback((dateStr: string) => events.filter(e => e.date === dateStr), [events])

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return { tasks: [] as Task[], events: [] as CalendarEvent[] }
    const q = searchQuery.toLowerCase()
    return {
      tasks: tasks.filter(t => t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)),
      events: events.filter(e => e.title.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)),
    }
  }, [searchQuery, tasks, events])

  const dismissAlert = useCallback((id: string) => { setAlerts(prev => prev.filter(a => a.id !== id)) }, [])

  const prevMonth = () => { if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(p => p - 1) } else { setCurrentMonth(p => p - 1) } }
  const nextMonth = () => { if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(p => p + 1) } else { setCurrentMonth(p => p + 1) } }

  const calendarDays = useMemo(() => {
    const daysInMonth = getDaysInMonth(currentYear, currentMonth)
    const firstDay = getFirstDayOfMonth(currentYear, currentMonth)
    const days: { date: string; day: number; isCurrentMonth: boolean }[] = []
    const prevMonthDays = getDaysInMonth(currentYear, currentMonth === 0 ? 11 : currentMonth - 1)
    for (let i = firstDay - 1; i >= 0; i--) {
      const day = prevMonthDays - i
      const month = currentMonth === 0 ? 11 : currentMonth - 1
      const year = currentMonth === 0 ? currentYear - 1 : currentYear
      days.push({ date: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, day, isCurrentMonth: false })
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ date: `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`, day: i, isCurrentMonth: true })
    }
    const remaining = 42 - days.length
    for (let i = 1; i <= remaining; i++) {
      const month = currentMonth === 11 ? 0 : currentMonth + 1
      const year = currentMonth === 11 ? currentYear + 1 : currentYear
      days.push({ date: `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`, day: i, isCurrentMonth: false })
    }
    return days
  }, [currentYear, currentMonth])

  const todayStr = new Date().toISOString().split('T')[0]

  const navItems: { id: ActiveSection; label: string; icon: any }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: HiHome },
    { id: 'tasks', label: 'Tasks', icon: HiClipboardDocumentList },
    { id: 'calendar', label: 'Calendar', icon: HiCalendarDays },
    { id: 'settings', label: 'Settings', icon: HiCog6Tooth },
  ]

  // ─── Sub-components ───
  const TaskCard = ({ task, showDrag = false }: { task: Task; showDrag?: boolean }) => (
    <div
      className={cn(
        'group flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-secondary/50 transition-all duration-150',
        task.completed && 'opacity-50',
        draggedTaskId === task.id && 'opacity-30 scale-95'
      )}
      draggable={showDrag}
      onDragStart={() => handleDragStart(task.id)}
      onDragOver={handleDragOver}
      onDrop={() => handleDrop(task.id)}
    >
      {showDrag && (
        <div className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground transition-colors">
          <RiDraggable className="w-4 h-4" />
        </div>
      )}
      <Checkbox
        checked={task.completed}
        onCheckedChange={() => toggleTask(task.id)}
        className="border-muted-foreground data-[state=checked]:bg-[hsl(160,70%,40%)] data-[state=checked]:border-[hsl(160,70%,40%)]"
      />
      <div className="flex-1 min-w-0">
        <p className={cn('text-sm font-medium truncate', task.completed && 'line-through text-muted-foreground')}>
          {task.title}
        </p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 border', PRIORITY_COLORS[task.priority] || '')}>
            {task.priority}
          </Badge>
          {task.category && (
            <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full', CATEGORY_COLORS[task.category] || CATEGORY_COLORS.Others)}>
              {task.category}
            </span>
          )}
          {task.dueDate && (
            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
              <HiClock className="w-3 h-3" />
              {formatDate(task.dueDate)}
            </span>
          )}
        </div>
      </div>
      <button onClick={() => deleteTask(task.id)} className="opacity-0 group-hover:opacity-100 p-1.5 text-muted-foreground hover:text-red-400 transition-all rounded-lg hover:bg-red-500/10">
        <HiTrash className="w-4 h-4" />
      </button>
    </div>
  )

  const EventCard = ({ event, showCountdown = false }: { event: CalendarEvent; showCountdown?: boolean }) => (
    <div
      className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-secondary/50 transition-all duration-150 cursor-pointer"
      onClick={() => { setSelectedEvent(event); setEventDetailOpen(true) }}
    >
      <div className={cn('w-1 self-stretch rounded-full flex-shrink-0',
        event.category === 'Work' ? 'bg-blue-500' : event.category === 'Study' ? 'bg-purple-500' :
        event.category === 'Personal' ? 'bg-teal-500' : 'bg-gray-500'
      )} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium truncate">{event.title}</p>
          {event.recurrence !== 'none' && <BiRepeat className="w-3.5 h-3.5 text-[hsl(160,70%,40%)] flex-shrink-0" />}
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {formatDate(event.date)} {formatTime(event.startTime)}
          {event.endTime && ` - ${formatTime(event.endTime)}`}
        </p>
      </div>
      {showCountdown && (
        <span className="text-xs font-medium text-[hsl(160,70%,40%)] whitespace-nowrap">{getCountdown(event.date, event.startTime)}</span>
      )}
    </div>
  )

  const CategoryChips = () => (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
      {['All', ...categories].map(cat => (
        <button
          key={cat}
          onClick={() => setCategoryFilter(cat)}
          className={cn(
            'px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border',
            categoryFilter === cat
              ? 'bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)] border-[hsl(160,70%,40%)]/30'
              : 'bg-secondary text-muted-foreground border-transparent hover:text-foreground hover:bg-secondary/80'
          )}
        >
          {cat}
        </button>
      ))}
    </div>
  )

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Alert Banner */}
      {alerts.length > 0 && (
        <div className="fixed top-0 left-0 right-0 z-[60] space-y-0.5">
          {alerts.map(alert => (
            <div key={alert.id} className="flex items-center justify-between px-4 py-3 bg-[hsl(160,70%,40%)] text-white shadow-lg">
              <div className="flex items-center gap-2">
                <HiBellAlert className="w-5 h-5" />
                <span className="text-sm font-medium">{alert.message}</span>
              </div>
              <button onClick={() => dismissAlert(alert.id)} className="p-1 hover:bg-white/20 rounded-lg transition-colors">
                <HiXMark className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Status Message */}
      {statusMessage && (
        <div className={cn(
          'fixed top-4 right-4 z-[60] flex items-center gap-2 px-4 py-2.5 rounded-xl border shadow-lg text-sm font-medium',
          statusMessage.type === 'success' && 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
          statusMessage.type === 'error' && 'bg-red-500/10 border-red-500/30 text-red-400',
          statusMessage.type === 'info' && 'bg-blue-500/10 border-blue-500/30 text-blue-400',
        )}>
          {statusMessage.type === 'success' && <HiCheck className="w-4 h-4" />}
          {statusMessage.type === 'error' && <HiExclamationTriangle className="w-4 h-4" />}
          {statusMessage.type === 'info' && <HiInformationCircle className="w-4 h-4" />}
          {statusMessage.text}
        </div>
      )}

      {/* Sidebar Desktop */}
      <aside className={cn(
        'hidden md:flex flex-col border-r border-[hsl(160,22%,12%)] bg-[hsl(160,30%,5%)] transition-all duration-300 flex-shrink-0',
        sidebarOpen ? 'w-60' : 'w-16'
      )}>
        <div className="flex items-center gap-3 px-4 h-16 border-b border-[hsl(160,22%,12%)]">
          {sidebarOpen && <h1 className="text-lg font-bold tracking-tight text-[hsl(160,70%,40%)]">TaskFlow</h1>}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="ml-auto p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors">
            {sidebarOpen ? <HiChevronLeft className="w-4 h-4" /> : <HiBars3 className="w-4 h-4" />}
          </button>
        </div>
        <nav className="flex-1 py-4 px-2 space-y-1">
          {navItems.map(item => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={cn(
                  'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                  activeSection === item.id
                    ? 'bg-[hsl(160,70%,40%)]/10 text-[hsl(160,70%,40%)]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && <span>{item.label}</span>}
              </button>
            )
          })}
        </nav>
        {sidebarOpen && (
          <div className="px-4 py-4 border-t border-[hsl(160,22%,12%)]">
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-secondary rounded-xl p-2.5 text-center">
                <p className="text-lg font-bold text-[hsl(160,70%,40%)]">{tasks.filter(t => !t.completed).length}</p>
                <p className="text-[10px] text-muted-foreground">Active</p>
              </div>
              <div className="bg-secondary rounded-xl p-2.5 text-center">
                <p className="text-lg font-bold text-[hsl(160,70%,40%)]">{events.length}</p>
                <p className="text-[10px] text-muted-foreground">Events</p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header */}
        <header className="flex items-center gap-4 px-4 md:px-6 h-16 border-b border-border bg-card/50 backdrop-blur-sm flex-shrink-0">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="md:hidden p-1.5 rounded-lg hover:bg-secondary text-muted-foreground">
            <HiBars3 className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-semibold hidden sm:block whitespace-nowrap">{navItems.find(n => n.id === activeSection)?.label}</h2>
          <div className="flex-1 max-w-md relative ml-auto">
            <div className="relative">
              <HiMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search tasks & events..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSearchOpen(!!e.target.value) }}
                onFocus={() => searchQuery && setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 200)}
                className="pl-10 bg-secondary border-border h-9 text-sm"
              />
              {searchQuery && (
                <button onClick={() => { setSearchQuery(''); setSearchOpen(false) }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <HiXMark className="w-4 h-4" />
                </button>
              )}
            </div>
            {searchOpen && searchQuery && (searchResults.tasks.length > 0 || searchResults.events.length > 0) && (
              <div className="absolute top-full mt-1 left-0 right-0 bg-popover border border-border rounded-xl shadow-xl z-50 max-h-80 overflow-auto">
                {searchResults.tasks.length > 0 && (
                  <div className="p-2">
                    <p className="text-xs text-muted-foreground px-2 pb-1 font-medium">Tasks</p>
                    {searchResults.tasks.slice(0, 5).map(t => (
                      <button key={t.id} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-secondary text-sm flex items-center gap-2" onClick={() => { setActiveSection('tasks'); setSearchOpen(false) }}>
                        <HiClipboardDocumentList className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">{t.title}</span>
                        <Badge variant="outline" className={cn('text-[10px] ml-auto', PRIORITY_COLORS[t.priority])}>{t.priority}</Badge>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.events.length > 0 && (
                  <div className="p-2 border-t border-border">
                    <p className="text-xs text-muted-foreground px-2 pb-1 font-medium">Events</p>
                    {searchResults.events.slice(0, 5).map(e => (
                      <button key={e.id} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-secondary text-sm flex items-center gap-2" onClick={() => { setActiveSection('calendar'); setSearchOpen(false) }}>
                        <HiCalendarDays className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">{e.title}</span>
                        <span className="text-xs text-muted-foreground ml-auto whitespace-nowrap">{formatDate(e.date)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto p-4 md:p-6 scrollbar-thin">

          {/* ═══ DASHBOARD ═══ */}
          {activeSection === 'dashboard' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              {/* Quick Add */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <HiPlus className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Quick add a task... (e.g. 'Finish report by Friday, high priority, Work')"
                    value={quickAddInput}
                    onChange={e => setQuickAddInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleQuickAdd()}
                    className="pl-10 bg-card border-border h-11"
                    disabled={quickAddLoading}
                  />
                </div>
                <Button onClick={handleQuickAdd} disabled={quickAddLoading || !quickAddInput.trim()} className="h-11 px-6 bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]">
                  {quickAddLoading ? <HiArrowPath className="w-4 h-4 animate-spin" /> : 'Add'}
                </Button>
              </div>
              <CategoryChips />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Today Tasks */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold flex items-center gap-2">
                      <HiClipboardDocumentList className="w-5 h-5 text-[hsl(160,70%,40%)]" />
                      Today&apos;s Tasks
                    </h3>
                    <Button variant="ghost" size="sm" onClick={() => { setTaskModalOpen(true); setTaskPreview(null); setTaskInput(''); setTaskError('') }} className="text-xs text-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,40%)]/10">
                      <HiPlus className="w-3.5 h-3.5 mr-1" /> Add Task
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {todayTasks.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                        <HiClipboardDocumentList className="w-10 h-10 mb-2 opacity-30" />
                        <p className="text-sm">No tasks for today</p>
                        <p className="text-xs mt-1">Use the quick add bar to create one</p>
                      </div>
                    ) : todayTasks.map(task => <TaskCard key={task.id} task={task} showDrag />)}
                  </div>
                </div>
                {/* Upcoming Events */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold flex items-center gap-2">
                      <HiCalendarDays className="w-5 h-5 text-[hsl(160,70%,40%)]" />
                      Upcoming Events
                    </h3>
                    <Button variant="ghost" size="sm" onClick={() => { setEventModalOpen(true); setEventPreview(null); setEventInput(''); setEventError('') }} className="text-xs text-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,40%)]/10">
                      <HiPlus className="w-3.5 h-3.5 mr-1" /> Add Event
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {upcomingEvents.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                        <HiCalendarDays className="w-10 h-10 mb-2 opacity-30" />
                        <p className="text-sm">No upcoming events</p>
                        <p className="text-xs mt-1">Click Add Event to schedule one</p>
                      </div>
                    ) : upcomingEvents.map(event => <EventCard key={event.id} event={event} showCountdown />)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══ TASKS ═══ */}
          {activeSection === 'tasks' && (
            <div className="space-y-4 max-w-4xl mx-auto">
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => { setTaskModalOpen(true); setTaskPreview(null); setTaskInput(''); setTaskError('') }} className="bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]">
                  <HiPlus className="w-4 h-4 mr-2" /> Add Task
                </Button>
                <div className="flex items-center gap-2 ml-auto">
                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
                    <SelectTrigger className="w-36 h-9 bg-secondary border-border text-sm">
                      <HiArrowsUpDown className="w-3.5 h-3.5 mr-1" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="priority">Priority</SelectItem>
                      <SelectItem value="dueDate">Due Date</SelectItem>
                      <SelectItem value="createdAt">Created</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={completionFilter} onValueChange={(v) => setCompletionFilter(v as any)}>
                    <SelectTrigger className="w-32 h-9 bg-secondary border-border text-sm">
                      <HiFunnel className="w-3.5 h-3.5 mr-1" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <CategoryChips />
              <div className="space-y-2">
                {filteredTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                    <HiClipboardDocumentList className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">No tasks found</p>
                    <p className="text-sm mt-1">Create a new task to get started</p>
                  </div>
                ) : filteredTasks.map(task => <TaskCard key={task.id} task={task} showDrag />)}
              </div>
            </div>
          )}

          {/* ═══ CALENDAR ═══ */}
          {activeSection === 'calendar' && (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" onClick={prevMonth} className="h-8 w-8"><HiChevronLeft className="w-4 h-4" /></Button>
                  <h3 className="text-lg font-semibold min-w-[180px] text-center">{MONTHS[currentMonth]} {currentYear}</h3>
                  <Button variant="ghost" size="icon" onClick={nextMonth} className="h-8 w-8"><HiChevronRight className="w-4 h-4" /></Button>
                </div>
                <Button onClick={() => { setEventModalOpen(true); setEventPreview(null); setEventInput(''); setEventError('') }} className="bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]">
                  <HiPlus className="w-4 h-4 mr-2" /> Add Event
                </Button>
              </div>
              <div className="border border-border rounded-xl overflow-hidden bg-card">
                <div className="grid grid-cols-7 border-b border-border">
                  {WEEKDAYS.map(day => (
                    <div key={day} className="p-2 text-center text-xs font-medium text-muted-foreground bg-secondary/50">{day}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {calendarDays.map((day, i) => {
                    const dayEvents = getEventsOnDay(day.date)
                    const isToday = day.date === todayStr
                    const isSelected = day.date === selectedDate
                    return (
                      <button
                        key={i}
                        onClick={() => setSelectedDate(day.date === selectedDate ? null : day.date)}
                        className={cn(
                          'relative min-h-[80px] md:min-h-[90px] p-1.5 border-r border-b border-border text-left transition-colors',
                          !day.isCurrentMonth && 'opacity-30',
                          isToday && 'bg-[hsl(160,70%,40%)]/5',
                          isSelected && 'bg-secondary ring-1 ring-[hsl(160,70%,40%)] ring-inset',
                          'hover:bg-secondary/50'
                        )}
                      >
                        <span className={cn('text-xs font-medium inline-flex items-center justify-center w-6 h-6 rounded-full', isToday && 'bg-[hsl(160,70%,40%)] text-white')}>
                          {day.day}
                        </span>
                        <div className="mt-0.5 space-y-0.5">
                          {dayEvents.slice(0, 2).map(ev => (
                            <div key={ev.id} className={cn('text-[9px] leading-tight px-1 py-0.5 rounded truncate cursor-pointer',
                              ev.category === 'Work' ? 'bg-blue-500/20 text-blue-400' : ev.category === 'Study' ? 'bg-purple-500/20 text-purple-400' : ev.category === 'Personal' ? 'bg-teal-500/20 text-teal-400' : 'bg-gray-500/20 text-gray-400'
                            )} onClick={(e) => { e.stopPropagation(); setSelectedEvent(ev); setEventDetailOpen(true) }}>
                              {ev.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && <span className="text-[9px] text-muted-foreground px-1">+{dayEvents.length - 2}</span>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
              {selectedDate && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-muted-foreground">Events on {formatDate(selectedDate)}</h4>
                  {getEventsOnDay(selectedDate).length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">No events on this day</p>
                  ) : getEventsOnDay(selectedDate).map(event => <EventCard key={event.id} event={event} showCountdown />)}
                </div>
              )}
            </div>
          )}

          {/* ═══ SETTINGS ═══ */}
          {activeSection === 'settings' && (
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Profile */}
              <div className="border border-border rounded-xl p-5 bg-card space-y-4">
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <HiUserCircle className="w-5 h-5 text-[hsl(160,70%,40%)]" /> Profile
                </h3>
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-[hsl(160,70%,40%)]/20 flex items-center justify-center">
                    <HiUserCircle className="w-8 h-8 text-[hsl(160,70%,40%)]" />
                  </div>
                  <div>
                    <p className="font-medium">User</p>
                    <p className="text-sm text-muted-foreground">Smart Task Manager</p>
                  </div>
                </div>
              </div>
              {/* Appearance */}
              <div className="border border-border rounded-xl p-5 bg-card space-y-4">
                <h3 className="text-base font-semibold flex items-center gap-2">
                  {darkMode ? <HiMoon className="w-5 h-5 text-[hsl(160,70%,40%)]" /> : <HiSun className="w-5 h-5 text-[hsl(160,70%,40%)]" />}
                  Appearance
                </h3>
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">Dark Mode</Label>
                    <p className="text-xs text-muted-foreground">Toggle between light and dark themes</p>
                  </div>
                  <Switch checked={darkMode} onCheckedChange={setDarkMode} />
                </div>
              </div>
              {/* Notifications */}
              <div className="border border-border rounded-xl p-5 bg-card space-y-4">
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <HiBell className="w-5 h-5 text-[hsl(160,70%,40%)]" /> Notifications
                </h3>
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">Push Notifications</Label>
                    <p className="text-xs text-muted-foreground">Enable browser notifications for reminders</p>
                  </div>
                  <Switch checked={notificationsEnabled} onCheckedChange={(checked) => { if (checked) requestNotificationPermission(); else setNotificationsEnabled(false) }} />
                </div>
                <Separator className="bg-border" />
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">Default Reminder</Label>
                    <p className="text-xs text-muted-foreground">Default reminder time before events</p>
                  </div>
                  <Select value={String(defaultReminderMinutes)} onValueChange={(v) => setDefaultReminderMinutes(Number(v))}>
                    <SelectTrigger className="w-32 h-9 bg-secondary border-border text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5 minutes</SelectItem>
                      <SelectItem value="10">10 minutes</SelectItem>
                      <SelectItem value="15">15 minutes</SelectItem>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="60">1 hour</SelectItem>
                      <SelectItem value="1440">1 day</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {/* Categories */}
              <div className="border border-border rounded-xl p-5 bg-card space-y-4">
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <HiTag className="w-5 h-5 text-[hsl(160,70%,40%)]" /> Categories
                </h3>
                <div className="space-y-2">
                  {categories.map(cat => (
                    <div key={cat} className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2">
                        <span className={cn('w-3 h-3 rounded-full', cat === 'Work' ? 'bg-blue-500' : cat === 'Study' ? 'bg-purple-500' : cat === 'Personal' ? 'bg-teal-500' : 'bg-gray-500')} />
                        <span className="text-sm">{cat}</span>
                      </div>
                      {!DEFAULT_CATEGORIES.includes(cat) && (
                        <button onClick={() => setCategories(prev => prev.filter(c => c !== cat))} className="p-1 text-muted-foreground hover:text-red-400 transition-colors">
                          <HiTrash className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input placeholder="New category name..." id="new-category-input" className="bg-secondary border-border h-9 text-sm"
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        const val = e.currentTarget.value.trim()
                        if (val && !categories.includes(val)) { setCategories(prev => [...prev, val]); e.currentTarget.value = '' }
                      }
                    }}
                  />
                  <Button variant="secondary" size="sm" className="h-9" onClick={() => {
                    const input = document.getElementById('new-category-input') as HTMLInputElement
                    if (input?.value.trim() && !categories.includes(input.value.trim())) { setCategories(prev => [...prev, input.value.trim()]); input.value = '' }
                  }}>Add</Button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Bottom Nav */}
        <nav className="md:hidden flex items-center justify-around border-t border-border bg-card/80 backdrop-blur-sm h-14 flex-shrink-0">
          {navItems.map(item => {
            const Icon = item.icon
            return (
              <button key={item.id} onClick={() => setActiveSection(item.id)}
                className={cn('flex flex-col items-center gap-0.5 py-1.5 px-3 rounded-lg transition-all', activeSection === item.id ? 'text-[hsl(160,70%,40%)]' : 'text-muted-foreground')}>
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* ═══ MODALS ═══ */}

      {/* Add Task Modal */}
      <Dialog open={taskModalOpen} onOpenChange={(open) => { setTaskModalOpen(open); if (!open) { setTaskPreview(null); setTaskError('') } }}>
        <DialogContent className="bg-card border-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HiClipboardDocumentList className="w-5 h-5 text-[hsl(160,70%,40%)]" /> Add Task
            </DialogTitle>
            <DialogDescription>Describe your task in natural language. The AI will extract priority, due date, and category.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Input placeholder="e.g., Finish report by Friday, high priority, Work" value={taskInput} onChange={e => setTaskInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && !taskPreview && handleParseTask()} className="bg-secondary border-border" disabled={taskLoading} />
              {taskError && <p className="text-xs text-red-400 flex items-center gap-1"><HiExclamationTriangle className="w-3.5 h-3.5" />{taskError}</p>}
            </div>
            {!taskPreview && (
              <Button onClick={handleParseTask} disabled={taskLoading || !taskInput.trim()} className="w-full bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]">
                {taskLoading ? <><HiArrowPath className="w-4 h-4 animate-spin mr-2" />Parsing...</> : 'Parse Task'}
              </Button>
            )}
            {taskPreview && (
              <div className="border border-border rounded-xl p-4 bg-secondary/50 space-y-3">
                <h4 className="text-sm font-semibold text-[hsl(160,70%,40%)]">Parsed Preview</h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs text-muted-foreground">Title</p><p className="font-medium">{taskPreview.title}</p></div>
                  <div><p className="text-xs text-muted-foreground">Priority</p><Badge variant="outline" className={cn('text-xs', PRIORITY_COLORS[taskPreview.priority] || '')}>{taskPreview.priority}</Badge></div>
                  <div><p className="text-xs text-muted-foreground">Due Date</p><p>{formatDate(taskPreview.dueDate)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Category</p><span className={cn('text-xs px-2 py-0.5 rounded-full', CATEGORY_COLORS[taskPreview.category] || CATEGORY_COLORS.Others)}>{taskPreview.category}</span></div>
                  {taskPreview.estimatedTime && <div className="col-span-2"><p className="text-xs text-muted-foreground">Estimated Time</p><p>{taskPreview.estimatedTime}</p></div>}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button onClick={() => confirmAddTask(taskPreview)} className="flex-1 bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]"><HiCheck className="w-4 h-4 mr-1" />Confirm</Button>
                  <Button variant="secondary" onClick={() => { setTaskPreview(null); setTaskInput('') }}>Retry</Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Event Modal */}
      <Dialog open={eventModalOpen} onOpenChange={(open) => { setEventModalOpen(open); if (!open) { setEventPreview(null); setEventError('') } }}>
        <DialogContent className="bg-card border-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HiCalendarDays className="w-5 h-5 text-[hsl(160,70%,40%)]" /> Add Event
            </DialogTitle>
            <DialogDescription>Describe your event in natural language. The AI will extract date, time, recurrence, and reminder.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Input placeholder="e.g., Team standup every weekday at 9am, remind 10 min before" value={eventInput} onChange={e => setEventInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && !eventPreview && handleParseEvent()} className="bg-secondary border-border" disabled={eventLoading} />
              {eventError && <p className="text-xs text-red-400 flex items-center gap-1"><HiExclamationTriangle className="w-3.5 h-3.5" />{eventError}</p>}
            </div>
            {!eventPreview && (
              <Button onClick={handleParseEvent} disabled={eventLoading || !eventInput.trim()} className="w-full bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]">
                {eventLoading ? <><HiArrowPath className="w-4 h-4 animate-spin mr-2" />Parsing...</> : 'Parse Event'}
              </Button>
            )}
            {eventPreview && (
              <div className="border border-border rounded-xl p-4 bg-secondary/50 space-y-3">
                <h4 className="text-sm font-semibold text-[hsl(160,70%,40%)]">Parsed Preview</h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs text-muted-foreground">Title</p><p className="font-medium">{eventPreview.title}</p></div>
                  <div><p className="text-xs text-muted-foreground">Date</p><p>{formatDate(eventPreview.date)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Time</p><p>{formatTime(eventPreview.startTime)}{eventPreview.endTime && ` - ${formatTime(eventPreview.endTime)}`}</p></div>
                  <div><p className="text-xs text-muted-foreground">Recurrence</p><div className="flex items-center gap-1">{eventPreview.recurrence !== 'none' && <BiRepeat className="w-3.5 h-3.5 text-[hsl(160,70%,40%)]" />}<span className="capitalize">{eventPreview.recurrence}</span></div></div>
                  <div><p className="text-xs text-muted-foreground">Reminder</p><p className="flex items-center gap-1"><HiBellAlert className="w-3.5 h-3.5 text-[hsl(160,70%,40%)]" />{eventPreview.reminderMinutes} min before</p></div>
                  <div><p className="text-xs text-muted-foreground">Category</p><span className={cn('text-xs px-2 py-0.5 rounded-full', CATEGORY_COLORS[eventPreview.category] || CATEGORY_COLORS.Others)}>{eventPreview.category}</span></div>
                  {Array.isArray(eventPreview.attendees) && eventPreview.attendees.length > 0 && <div className="col-span-2"><p className="text-xs text-muted-foreground">Attendees</p><p>{eventPreview.attendees.join(', ')}</p></div>}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button onClick={() => confirmAddEvent(eventPreview)} className="flex-1 bg-[hsl(160,70%,40%)] text-white hover:bg-[hsl(160,70%,35%)]"><HiCheck className="w-4 h-4 mr-1" />Confirm</Button>
                  <Button variant="secondary" onClick={() => { setEventPreview(null); setEventInput('') }}>Retry</Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Event Detail Modal */}
      <Dialog open={eventDetailOpen} onOpenChange={setEventDetailOpen}>
        <DialogContent className="bg-card border-border max-w-md">
          {selectedEvent && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <div className={cn('w-2 h-6 rounded-full',
                    selectedEvent.category === 'Work' ? 'bg-blue-500' : selectedEvent.category === 'Study' ? 'bg-purple-500' : selectedEvent.category === 'Personal' ? 'bg-teal-500' : 'bg-gray-500'
                  )} />
                  {selectedEvent.title}
                </DialogTitle>
                <DialogDescription>Event Details</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-3"><HiCalendarDays className="w-4 h-4 text-muted-foreground" /><span>{formatDate(selectedEvent.date)}</span></div>
                <div className="flex items-center gap-3"><HiClock className="w-4 h-4 text-muted-foreground" /><span>{formatTime(selectedEvent.startTime)}{selectedEvent.endTime && ` - ${formatTime(selectedEvent.endTime)}`}</span></div>
                {selectedEvent.recurrence !== 'none' && <div className="flex items-center gap-3"><BiRepeat className="w-4 h-4 text-muted-foreground" /><span className="capitalize">{selectedEvent.recurrence}</span></div>}
                <div className="flex items-center gap-3"><HiBellAlert className="w-4 h-4 text-muted-foreground" /><span>{selectedEvent.reminderMinutes} min before</span></div>
                <div className="flex items-center gap-3"><HiTag className="w-4 h-4 text-muted-foreground" /><span className={cn('text-xs px-2 py-0.5 rounded-full', CATEGORY_COLORS[selectedEvent.category] || CATEGORY_COLORS.Others)}>{selectedEvent.category}</span></div>
                {Array.isArray(selectedEvent.attendees) && selectedEvent.attendees.length > 0 && (
                  <div className="flex items-center gap-3"><HiUserCircle className="w-4 h-4 text-muted-foreground" /><span>{selectedEvent.attendees.join(', ')}</span></div>
                )}
                <Separator className="bg-border" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Countdown</span>
                  <span className="font-semibold text-[hsl(160,70%,40%)]">{getCountdown(selectedEvent.date, selectedEvent.startTime)}</span>
                </div>
              </div>
              <DialogFooter>
                <Button variant="destructive" size="sm" onClick={() => deleteEvent(selectedEvent.id)}>
                  <HiTrash className="w-4 h-4 mr-1" /> Delete Event
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
