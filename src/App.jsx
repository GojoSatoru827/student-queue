import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, Plus, CheckCircle2, Clock, Shield, ShieldCheck, 
  Trash2, RotateCcw, Lock, Search, BookOpen, UserPlus, 
  Sparkles, XCircle
} from 'lucide-react';
import { db, isFirebaseConfigured } from './firebaseConfig';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';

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
  // В новом формате slots[subjectId] = { "1": { name, priority, joinedAt, deviceId }, "5": { ... } }
  slots: {
    econ: {},
    math: {},
    stat: {}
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
  
  // Модалка выбора фамилии при клике на свободный номер
  const [bookingSlotNum, setBookingSlotNum] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Админ-состояния
  const [isAdmin, setIsAdmin] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Прочие модалки
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [rosterText, setRosterText] = useState('');
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [showPassModal, setShowPassModal] = useState(false);
  const [newPassInput, setNewPassInput] = useState('');

  // Анти-спам и уведомления
  const [lastActionTime, setLastActionTime] = useState(0);
  const [toast, setToast] = useState(null);

  const deviceId = useMemo(() => getDeviceId(), []);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Синхронизация с Firestore или LocalStorage
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      const docRef = doc(db, 'group_queues', 'main_group_slots');
      const unsub = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const remoteData = snap.data();
          setData({
            ...DEFAULT_STATE,
            ...remoteData,
            slots: remoteData.slots || {}
          });
        } else {
          setDoc(docRef, DEFAULT_STATE);
        }
      });
      return () => unsub();
    } else {
      const saved = localStorage.getItem('student_queue_slots_data');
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
        const docRef = doc(db, 'group_queues', 'main_group_slots');
        await setDoc(docRef, newData);
      } catch (err) {
        showToast('Ошибка сохранения в облако. Проверь настройки Firebase.', 'error');
      }
    } else {
      localStorage.setItem('student_queue_slots_data', JSON.stringify(newData));
    }
  };

  const activeSubject = data.subjects.find(s => s.id === activeSubjectId) || data.subjects[0];
  const currentSlots = (activeSubject && data.slots[activeSubject.id]) || {};
  const totalSeats = data.roster.length;

  // Проверяем, заняло ли текущее устройство уже какой-то номер по этому предмету
  const mySlotNumber = useMemo(() => {
    for (const [num, info] of Object.entries(currentSlots)) {
      if (info && info.deviceId === deviceId) return num;
    }
    return null;
  }, [currentSlots, deviceId]);

  const occupiedCount = Object.keys(currentSlots).length;

  const filteredRoster = useMemo(() => {
    return data.roster.filter(name =>
      name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [data.roster, searchQuery]);

  const handleOpenSlotModal = (slotNum) => {
    if (currentSlots[slotNum]) return;
    if (!isAdmin && mySlotNumber) {
      showToast(`Ты уже занимаешь место №${mySlotNumber}. Сначала отмени его, чтобы выбрать другое.`, 'error');
      return;
    }
    setSearchQuery('');
    setBookingSlotNum(slotNum);
  };

  const handleConfirmBooking = (studentName) => {
    if (!bookingSlotNum) return;

    const now = Date.now();
    if (!isAdmin && now - lastActionTime < 2500) {
      showToast('Подожди пару секунд перед следующим действием', 'error');
      return;
    }

    if (currentSlots[bookingSlotNum]) {
      showToast('Этот номер только что занял кто-то другой!', 'error');
      setBookingSlotNum(null);
      return;
    }

    const alreadyBooked = Object.values(currentSlots).some(s => s.name === studentName);
    if (alreadyBooked) {
      showToast('Этот студент уже записан на другой номер', 'error');
      return;
    }

    const updatedSubjectSlots = {
      ...currentSlots,
      [bookingSlotNum]: {
        name: studentName,
        priority: false,
        joinedAt: now,
        deviceId: isAdmin ? 'admin_added' : deviceId
      }
    };

    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: updatedSubjectSlots
      }
    });

    setBookingSlotNum(null);
    setLastActionTime(now);
    showToast(`${studentName} занял(а) место №${bookingSlotNum}`, 'success');
  };

  const handleFreeSlot = (slotNum, reason = 'done') => {
    const updatedSubjectSlots = { ...currentSlots };
    delete updatedSubjectSlots[slotNum];
    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: updatedSubjectSlots
      }
    });
    showToast(
      reason === 'done' ? `Место №${slotNum} отмечено как «Сдал»` : `Бронь места №${slotNum} отменена`,
      'info'
    );
  };

  const handleTogglePriority = (slotNum) => {
    const item = currentSlots[slotNum];
    if (!item) return;
    const updatedSubjectSlots = {
      ...currentSlots,
      [slotNum]: { ...item, priority: !item.priority }
    };
    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: updatedSubjectSlots
      }
    });
  };

  // Завершить пару: все, кто остался в слотах, сдвигаются на места 1, 2, 3... с приоритетом
  const handleEndClassCarryOver = () => {
    const sortedEntries = Object.entries(currentSlots)
      .sort(([a], [b]) => Number(a) - Number(b));

    if (sortedEntries.length === 0) return;

    const carriedOverSlots = {};
    sortedEntries.forEach(([_, info], index) => {
      carriedOverSlots[String(index + 1)] = {
        ...info,
        priority: true
      };
    });

    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: carriedOverSlots
      }
    });
    showToast('Пара завершена! Оставшиеся перенесены на первые места (1, 2, 3...)', 'success');
  };

  const handleRollbackSpam = () => {
    const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
    const cleaned = {};
    let removedCount = 0;

    for (const [num, info] of Object.entries(currentSlots)) {
      if (info.joinedAt < fiveMinsAgo) {
        cleaned[num] = info;
      } else {
        removedCount++;
      }
    }

    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: cleaned
      }
    });
    showToast(`Удалено броней за последние 5 мин: ${removedCount}`, 'info');
  };

  const handleClearQueue = () => {
    saveState({
      ...data,
      slots: {
        ...data.slots,
        [activeSubject.id]: {}
      }
    });
    showToast('Все места по предмету очищены', 'info');
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (passwordInput === data.adminPassword) {
      setIsAdmin(true);
      setShowLoginModal(false);
      setPasswordInput('');
      setLoginError('');
      showToast('Режим админа активирован', 'success');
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
      slots: { ...data.slots, [id]: {} }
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
    const updatedSlots = { ...data.slots };
    delete updatedSlots[subjId];
    saveState({
      ...data,
      subjects: updatedSubjects,
      slots: updatedSlots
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
    showToast('Пароль админа изменен', 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {!isFirebaseConfigured && (
        <div className="bg-amber-500 text-white text-xs sm:text-sm py-2 px-4 text-center font-medium">
          Локальный демо-режим: проверь ключи Firebase в файле <code className="bg-amber-600 px-1.5 py-0.5 rounded">src/firebaseConfig.js</code>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white transition-all ${
          toast.type === 'error' ? 'bg-rose-600' : toast.type === 'success' ? 'bg-emerald-600' : 'bg-slate-800'
        }`}>
          {toast.msg}
        </div>
      )}

      {/* Шапка */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight">Очередь на сдачу</h1>
              <p className="text-xs text-slate-500">Выбери свободный номер (1–{totalSeats})</p>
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
                  Список группы ({totalSeats})
                </button>
                <button
                  onClick={() => setShowPassModal(true)}
                  title="Сменить пароль админа"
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
                Админ (Выйти)
              </button>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                Админ
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Вкладки предметов */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {data.subjects.map(subj => {
            const count = Object.keys(data.slots[subj.id] || {}).length;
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
                    {count}/{totalSeats}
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

        {/* Панель управления */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
          <div className="text-xs sm:text-sm text-slate-600">
            Занято мест: <strong className="text-slate-900">{occupiedCount}</strong> из {totalSeats}
            {mySlotNumber && (
              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                Ваш номер: №{mySlotNumber}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
                <button
                  onClick={handleEndClassCarryOver}
                  disabled={occupiedCount === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white transition shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Завершить пару (перенести)
                </button>
                <button
                  onClick={handleRollbackSpam}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-slate-700 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Откат (5 мин)
                </button>
                <button
                  onClick={handleClearQueue}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-slate-700 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Очистить
                </button>
              </>
            )}
          </div>
        </div>

        {/* Список слотов 1..N */}
        <div className="space-y-2">
          {Array.from({ length: totalSeats }, (_, i) => {
            const slotNum = String(i + 1);
            const occupant = currentSlots[slotNum];
            const isMine = occupant && occupant.deviceId === deviceId;

            if (!occupant) {
              // СВОБОДНЫЙ НОМЕР
              return (
                <button
                  key={slotNum}
                  onClick={() => handleOpenSlotModal(slotNum)}
                  className="w-full bg-white hover:bg-indigo-50/60 border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-4 py-3 flex items-center justify-between transition group text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-indigo-600 group-hover:text-white text-slate-500 font-bold text-sm flex items-center justify-center transition">
                      {slotNum}
                    </div>
                    <span className="text-sm text-slate-400 group-hover:text-indigo-700 font-medium transition">
                      Свободно — нажми, чтобы занять №{slotNum}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-indigo-600 opacity-0 group-hover:opacity-100 transition">
                    + Занять
                  </span>
                </button>
              );
            }

            // ЗАНЯТЫЙ НОМЕР
            return (
              <div
                key={slotNum}
                className={`bg-white rounded-xl border p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 transition ${
                  occupant.priority
                    ? 'border-amber-300 bg-amber-50/30'
                    : isMine
                    ? 'border-indigo-300 bg-indigo-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                    occupant.priority
                      ? 'bg-amber-500 text-white'
                      : 'bg-indigo-600 text-white'
                  }`}>
                    {slotNum}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm sm:text-base text-slate-900">
                        {occupant.name}
                      </span>
                      {occupant.priority && (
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
                  {/* Кнопка отмены своей брони для самого студента */}
                  {isMine && !isAdmin && (
                    <button
                      onClick={() => handleFreeSlot(slotNum, 'cancel')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Освободить
                    </button>
                  )}

                  {isAdmin && (
                    <>
                      <button
                        onClick={() => handleTogglePriority(slotNum)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                          occupant.priority
                            ? 'bg-amber-100 border-amber-300 text-amber-800'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Не успел
                      </button>

                      <button
                        onClick={() => handleFreeSlot(slotNum, 'done')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Сдал
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Модалка выбора фамилии для номера */}
      {bookingSlotNum && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                Занять место <span className="text-indigo-600">№{bookingSlotNum}</span>
              </h3>
              <button onClick={() => setBookingSlotNum(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Поиск по фамилии..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoFocus
              />
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filteredRoster.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">Ничего не найдено</div>
              ) : (
                filteredRoster.map(student => {
                  const existingEntry = Object.entries(currentSlots).find(([_, s]) => s.name === student);
                  return (
                    <button
                      key={student}
                      type="button"
                      disabled={Boolean(existingEntry)}
                      onClick={() => handleConfirmBooking(student)}
                      className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between transition ${
                        existingEntry
                          ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                          : 'hover:bg-indigo-50 text-slate-800'
                      }`}
                    >
                      <span>{student}</span>
                      {existingEntry && (
                        <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                          уже на №{existingEntry[0]}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Модалка входа для админа */}
      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAdminLogin} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Вход для админа</h3>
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

      {/* Модалка списка группы */}
      {showRosterModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Список группы</h3>
              <button onClick={() => setShowRosterModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <p className="text-xs text-slate-500">По одному студенту на каждой строке (от числа строк зависит количество мест):</p>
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

      {/* Модалка добавления предмета */}
      {showSubjectModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddSubject} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Добавить предмет</h3>
              <button type="button" onClick={() => setShowSubjectModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <input
              type="text"
              placeholder="Название предмета"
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

      {/* Модалка смены пароля */}
      {showPassModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleChangePassword} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Новый пароль админа</h3>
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
