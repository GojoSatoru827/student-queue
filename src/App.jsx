import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, Plus, CheckCircle2, Clock, Shield, ShieldCheck, 
  Trash2, ArrowUp, ArrowDown, RotateCcw, Lock, Unlock, 
  Search, AlertTriangle, BookOpen, UserPlus, Sparkles
} from 'lucide-react';
import { db, isFirebaseConfigured } from './firebaseConfig';
import { 
  doc, onSnapshot, setDoc, getDoc 
} from 'firebase/firestore';

const INITIAL_SUBJECTS = [
  { id: 'econ', name: 'Экономика' },
  { id: 'math', name: 'Математический анализ' },
  { id: 'stat', name: 'Статистика' }
];

const INITIAL_ROSTER = [
  'Алимджанов Фаррух',
  'Амруллаев Азизбек',
  'Анварбеков Авазбек',
  'Зафархужаев Саидакмалхон',
  'Каримов Абдумалик',
  'Колотаева Екатерина',
  'Мансурова Камилла',
  'Мирзаахмедова Нигинабону',
  'Назруллаева Замира',
  'Патидинов Тимур',
  'Пулатов Абдулло',
  'Разматов Рахматжон',
  'Рахимгазиева Лола',
  'Рахимджанова Камилла',
  'Рахимов Шахзод',
  'Саид Мухаммад Хамид',
  'Саид-Азизов Саид-Омонхон',
  'Сальникова Алина',
  'Соколова Ангелина',
  'Турабджанова Гузал',
  'Тураева Севинч',
  'Филинович Александр',
  'Хайдаров Сардор',
  'Халилов Бекзод',
  'Черняева Анастасия',
  'Шкляр Анастасия',
  'Юнусова Эъзоза',
  'Юсупова Тамила'
];

const DEFAULT_STATE = {
  subjects: INITIAL_SUBJECTS,
  roster: INITIAL_ROSTER,
  queues: {
    econ: [],
    math: [],
    stat: []
  },
  adminPassword: 'admin123'
};

function getDeviceId() {
  let id = localStorage.getItem('queue_device_id');
  if (!id) {
    id = 'dev_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
    localStorage.setItem('queue_device_id', id);
  }
  return id;
}

export default function App() {
  const [data, setData] = useState(DEFAULT_STATE);
  const [activeSubjectId, setActiveSubjectId] = useState('econ');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Admin states
  const [isAdmin, setIsAdmin] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Modals
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [rosterText, setRosterText] = useState('');
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [showPassModal, setShowPassModal] = useState(false);
  const [newPassInput, setNewPassInput] = useState('');

  // Anti-spam & Feedback
  const [lastActionTime, setLastActionTime] = useState(0);
  const [toast, setToast] = useState(null);

  const deviceId = useMemo(() => getDeviceId(), []);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Sync with Firestore or LocalStorage fallback
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      const docRef = doc(db, 'group_queues', 'main_group');
      const unsub = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const remoteData = snap.data();
          setData({
            ...DEFAULT_STATE,
            ...remoteData,
            queues: remoteData.queues || {}
          });
        } else {
          setDoc(docRef, DEFAULT_STATE);
        }
      });
      return () => unsub();
    } else {
      const saved = localStorage.getItem('student_queue_local_data');
      if (saved) {
        try {
          setData(JSON.parse(saved));
        } catch (e) {}
      }
    }
  }, []);

  const saveState = async (newData) => {
    setData(newData);
    if (isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, 'group_queues', 'main_group');
        await setDoc(docRef, newData);
      } catch (err) {
        showToast('Ошибка сохранения в облако. Проверь настройки Firebase.', 'error');
      }
    } else {
      localStorage.setItem('student_queue_local_data', JSON.stringify(newData));
    }
  };

  const activeSubject = data.subjects.find(s => s.id === activeSubjectId) || data.subjects[0];
  const currentQueue = (activeSubject && data.queues[activeSubject.id]) || [];

  // Check if current device already has an active slot in this subject
  const deviceHasSlot = useMemo(() => {
    return currentQueue.some(item => item.deviceId === deviceId);
  }, [currentQueue, deviceId]);

  const filteredRoster = useMemo(() => {
    return data.roster.filter(name =>
      name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [data.roster, searchQuery]);

  const handleJoinQueue = () => {
    if (!selectedStudent) {
      showToast('Выбери фамилию из списка группы', 'error');
      return;
    }

    const now = Date.now();
    if (!isAdmin && now - lastActionTime < 3000) {
      showToast('Подожди 3 секунды перед следующим действием', 'error');
      return;
    }

    if (!isAdmin && deviceHasSlot) {
      showToast('С твоего устройства уже занято 1 место по этому предмету', 'error');
      return;
    }

    if (currentQueue.some(item => item.name === selectedStudent)) {
      showToast('Этот студент уже стоит в очереди', 'error');
      return;
    }

    if (currentQueue.length >= data.roster.length) {
      showToast('Достигнут лимит очереди по размеру группы', 'error');
      return;
    }

    const newItem = {
      id: 'q_' + now + '_' + Math.random().toString(36).substring(2, 6),
      name: selectedStudent,
      priority: false,
      joinedAt: now,
      deviceId: isAdmin ? 'admin_added' : deviceId
    };

    const updatedQueues = {
      ...data.queues,
      [activeSubject.id]: [...currentQueue, newItem]
    };

    saveState({ ...data, queues: updatedQueues });
    setSelectedStudent('');
    setSearchQuery('');
    setLastActionTime(now);
    showToast(`${newItem.name} добавлен(а) в очередь`, 'success');
  };

  const handleMarkDone = (itemId) => {
    const updatedList = currentQueue.filter(item => item.id !== itemId);
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: updatedList }
    });
    showToast('Отмечено как «Сдал»', 'success');
  };

  const handleTogglePriority = (itemId) => {
    const updatedList = currentQueue.map(item =>
      item.id === itemId ? { ...item, priority: !item.priority } : item
    );
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: updatedList }
    });
  };

  const handleEndClassCarryOver = () => {
    if (currentQueue.length === 0) return;
    // All remaining students get priority=true and move to the top in their relative order
    const carriedOver = currentQueue.map(item => ({
      ...item,
      priority: true
    }));
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: carriedOver }
    });
    showToast('Пара завершена! Оставшиеся закреплены в приоритете на следующую пару', 'success');
  };

  const handleRollbackSpam = () => {
    const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
    const cleaned = currentQueue.filter(item => item.joinedAt < fiveMinsAgo);
    const removedCount = currentQueue.length - cleaned.length;
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: cleaned }
    });
    showToast(`Удалено записей за последние 5 мин: ${removedCount}`, 'info');
  };

  const handleMoveItem = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= currentQueue.length) return;
    const copy = [...currentQueue];
    const [moved] = copy.splice(index, 1);
    copy.splice(newIndex, 0, moved);
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: copy }
    });
  };

  const handleClearQueue = () => {
    saveState({
      ...data,
      queues: { ...data.queues, [activeSubject.id]: [] }
    });
    showToast('Очередь очищена', 'info');
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (passwordInput === data.adminPassword) {
      setIsAdmin(true);
      setShowLoginModal(false);
      setPasswordInput('');
      setLoginError('');
      showToast('Режим старосты активирован', 'success');
    } else {
      setLoginError('Неверный пароль');
    }
  };

  const handleSaveRoster = () => {
    const lines = rosterText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(lines));
    if (unique.length === 0) {
      showToast('Список не может быть пустым', 'error');
      return;
    }
    saveState({ ...data, roster: unique });
    setShowRosterModal(false);
    showToast(`Список группы обновлен (${unique.length} чел.)`, 'success');
  };

  const handleAddSubject = (e) => {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    const id = 'subj_' + Date.now();
    const updatedSubjects = [...data.subjects, { id, name: trimmed }];
    saveState({
      ...data,
      subjects: updatedSubjects,
      queues: { ...data.queues, [id]: [] }
    });
    setActiveSubjectId(id);
    setNewSubjectName('');
    setShowSubjectModal(false);
    showToast(`Предмет «${trimmed}» добавлен`, 'success');
  };

  const handleDeleteSubject = (subjId) => {
    if (data.subjects.length <= 1) {
      showToast('Нельзя удалить последний предмет', 'error');
      return;
    }
    const updatedSubjects = data.subjects.filter(s => s.id !== subjId);
    const updatedQueues = { ...data.queues };
    delete updatedQueues[subjId];
    saveState({
      ...data,
      subjects: updatedSubjects,
      queues: updatedQueues
    });
    if (activeSubjectId === subjId) {
      setActiveSubjectId(updatedSubjects[0].id);
    }
    showToast('Предмет удален', 'info');
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    if (newPassInput.trim().length < 4) {
      showToast('Пароль должен быть не короче 4 символов', 'error');
      return;
    }
    saveState({ ...data, adminPassword: newPassInput.trim() });
    setNewPassInput('');
    setShowPassModal(false);
    showToast('Пароль старосты изменен', 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Warning banner if Firebase keys are not yet inserted */}
      {!isFirebaseConfigured && (
        <div className="bg-amber-500 text-white text-xs sm:text-sm py-2 px-4 text-center font-medium">
          Локальный демо-режим: чтобы очередь синхронизировалась у всей группы, вставь ключи Firebase в файл <code className="bg-amber-600 px-1.5 py-0.5 rounded">src/firebaseConfig.js</code>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white transition-all ${
          toast.type === 'error' ? 'bg-rose-600' : toast.type === 'success' ? 'bg-emerald-600' : 'bg-slate-800'
        }`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight">Очередь на сдачу</h1>
              <p className="text-xs text-slate-500">Защита от дублей • Перенос должников</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <>
                <button
                  onClick={() => {
                    setRosterText(data.roster.join('\n'));
                    setShowRosterModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Список группы ({data.roster.length})
                </button>
                <button
                  onClick={() => setShowPassModal(true)}
                  title="Сменить пароль старосты"
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                >
                  <Lock className="w-4 h-4" />
                </button>
              </>
            )}

            {isAdmin ? (
              <button
                onClick={() => setIsAdmin(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                Староста (Выйти)
              </button>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                Староста
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {/* Subject Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {data.subjects.map(subj => {
            const count = (data.queues[subj.id] || []).length;
            const isSelected = activeSubject?.id === subj.id;
            return (
              <div key={subj.id} className="relative flex items-center shrink-0">
                <button
                  onClick={() => setActiveSubjectId(subj.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4 opacity-80" />
                  <span>{subj.name}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                    isSelected ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                </button>
                {isAdmin && data.subjects.length > 1 && (
                  <button
                    onClick={() => handleDeleteSubject(subj.id)}
                    className="ml-1 p-1 text-slate-400 hover:text-rose-600 rounded"
                    title="Удалить предмет"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {isAdmin && (
            <button
              onClick={() => setShowSubjectModal(true)}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl text-sm font-medium border border-dashed border-slate-300 text-slate-600 hover:border-indigo-400 hover:text-indigo-600 bg-white transition"
            >
              <Plus className="w-4 h-4" />
              Предмет
            </button>
          )}
        </div>

        {/* Join Form Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm text-slate-800">
              Записаться в очередь: <span className="text-indigo-600">{activeSubject?.name}</span>
            </h2>
            {!isAdmin && deviceHasSlot && (
              <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                Место с этого устройства уже занято
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Начни вводить фамилию из списка группы..."
                  value={selectedStudent || searchQuery}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setSelectedStudent('');
                    setSearchQuery(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  disabled={!isAdmin && deviceHasSlot}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>

              {isDropdownOpen && (!deviceHasSlot || isAdmin) && (
                <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                  {filteredRoster.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500 text-center">
                      Фамилия не найдена в списке группы
                    </div>
                  ) : (
                    filteredRoster.map(student => {
                      const alreadyInQueue = currentQueue.some(q => q.name === student);
                      return (
                        <button
                          key={student}
                          type="button"
                          disabled={alreadyInQueue}
                          onClick={() => {
                            setSelectedStudent(student);
                            setSearchQuery('');
                            setIsDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between transition ${
                            alreadyInQueue
                              ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                              : 'hover:bg-indigo-50 text-slate-800'
                          }`}
                        >
                          <span>{student}</span>
                          {alreadyInQueue && (
                            <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                              уже в очереди
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <button
              onClick={handleJoinQueue}
              disabled={!selectedStudent || (!isAdmin && deviceHasSlot)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-semibold transition shadow-sm shrink-0"
            >
              <Plus className="w-4 h-4" />
              Встать в очередь
            </button>
          </div>
        </div>

        {/* Class Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100/80 border border-slate-200/80 rounded-xl px-4 py-2.5">
          <div className="text-xs text-slate-600">
            Всего в очереди: <strong className="text-slate-900">{currentQueue.length}</strong> из {data.roster.length}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleEndClassCarryOver}
              disabled={currentQueue.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white transition shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Завершить пару (перенести оставшихся)
            </button>

            {isAdmin && (
              <>
                <button
                  onClick={handleRollbackSpam}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 transition"
                  title="Удалить всех, кто записался за последние 5 минут"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Откатить спам (5 мин)
                </button>
                <button
                  onClick={handleClearQueue}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-slate-700 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Очистить
                </button>
              </>
            )}
          </div>
        </div>

        {/* Queue List */}
        <div className="space-y-2.5">
          {currentQueue.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">Очередь пока пуста</p>
              <p className="text-xs text-slate-500 mt-1">Выбери свою фамилию выше, чтобы занять место</p>
            </div>
          ) : (
            currentQueue.map((item, idx) => {
              const isMine = item.deviceId === deviceId;
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-xl border p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 transition ${
                    item.priority
                      ? 'border-amber-300 bg-amber-50/30'
                      : isMine
                      ? 'border-indigo-300 bg-indigo-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                      item.priority
                        ? 'bg-amber-500 text-white'
                        : idx === 0
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}>
                      {idx + 1}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm sm:text-base text-slate-900">
                          {item.name}
                        </span>
                        {item.priority && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            Приоритет (с прошлой пары)
                          </span>
                        )}
                        {isMine && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                            Это вы
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto">
                    {isAdmin && (
                      <div className="flex items-center mr-1 border-r border-slate-200 pr-1.5 gap-0.5">
                        <button
                          onClick={() => handleMoveItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                          title="Поднять выше"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleMoveItem(idx, 1)}
                          disabled={idx === currentQueue.length - 1}
                          className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                          title="Опустить ниже"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => handleTogglePriority(item.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                        item.priority
                          ? 'bg-amber-100 border-amber-300 text-amber-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700'
                      }`}
                      title="Отметить, что не успел ответить на этой паре"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Не успел
                    </button>

                    <button
                      onClick={() => handleMarkDone(item.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Сдал
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>

      {/* Admin Login Modal */}
      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAdminLogin} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Вход для старосты</h3>
              <button type="button" onClick={() => setShowLoginModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <p className="text-xs text-slate-500">Пароль по умолчанию: <code className="bg-slate-100 px-1.5 py-0.5 rounded">admin123</code></p>
            <input
              type="password"
              placeholder="Введи пароль..."
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoFocus
            />
            {loginError && <p className="text-xs text-rose-600">{loginError}</p>}
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
              Войти
            </button>
          </form>
        </div>
      )}

      {/* Roster Modal */}
      {showRosterModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Список группы (Whitelist)</h3>
              <button onClick={() => setShowRosterModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <p className="text-xs text-slate-500">Вставь фамилии и имена студентов — по одному человеку на каждой строке:</p>
            <textarea
              rows={10}
              value={rosterText}
              onChange={(e) => setRosterText(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowRosterModal(false)} className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100">
                Отмена
              </button>
              <button onClick={handleSaveRoster} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
                Сохранить список
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Subject Modal */}
      {showSubjectModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddSubject} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Добавить предмет</h3>
              <button type="button" onClick={() => setShowSubjectModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <input
              type="text"
              placeholder="Название предмета (например: Макроэкономика)"
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoFocus
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
              Добавить
            </button>
          </form>
        </div>
      )}

      {/* Change Password Modal */}
      {showPassModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleChangePassword} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Новый пароль старосты</h3>
              <button type="button" onClick={() => setShowPassModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <input
              type="text"
              placeholder="Минимум 4 символа..."
              value={newPassInput}
              onChange={(e) => setNewPassInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoFocus
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
              Обновить пароль
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
