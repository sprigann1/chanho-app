import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import {
  collection, doc, onSnapshot, addDoc, setDoc, deleteDoc, query, orderBy, writeBatch,
  getDocs, where,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject, listAll } from 'firebase/storage';
import { db, storage } from '../firebase';
import { DEFAULT_SALARY } from '../utils/siteFields';

const SALARY_KEY = 'salary_settings';
function readSalaryCache() {
  try { return { ...DEFAULT_SALARY, ...(JSON.parse(localStorage.getItem(SALARY_KEY)) || {}) }; } catch { return { ...DEFAULT_SALARY }; }
}

const DataContext = createContext(null);

const CACHE_KEY = 'chanho_v1';

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}
function writeCache(sites, companies, todos) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ sites, companies, todos })); } catch {}
}

export function DataProvider({ children }) {
  const [sites, setSites]         = useState([]);
  const [companies, setCompanies] = useState([]);
  const [todos, setTodos]         = useState([]);
  const [notes, setNotes]         = useState([]);
  const [salary, setSalary]       = useState(readSalaryCache);
  const [loading, setLoading]     = useState(true);
  const [synced, setSynced]       = useState(false); // 서버 최신 데이터 도착 (휴대폰 저장본 아님)
  const [toast, setToast]         = useState(null);

  const toastTimer = useRef(null);
  const readySet = useRef(new Set());
  const companiesRef = useRef([]);
  companiesRef.current = companies;

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  }, []);

  useEffect(() => {
    const cache = readCache();
    if (cache?.sites?.length || cache?.companies?.length) {
      setSites(cache.sites || []);
      setCompanies(cache.companies || []);
      setTodos(cache.todos || []);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const markReady = (key) => {
      readySet.current.add(key);
      if (readySet.current.size >= 3) { setLoading(false); setSynced(true); }
    };

    let latestSites     = [];
    let latestCompanies = [];
    let latestTodos     = [];

    const unsubCompanies = onSnapshot(
      query(collection(db, 'companies'), orderBy('name')),
      (snap) => {
        latestCompanies = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setCompanies(latestCompanies);
        writeCache(latestSites, latestCompanies, latestTodos);
        markReady('companies');
      },
    );

    const unsubSites = onSnapshot(
      query(collection(db, 'sites'), orderBy('createdAt', 'desc')),
      (snap) => {
        latestSites = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setSites(latestSites);
        writeCache(latestSites, latestCompanies, latestTodos);
        markReady('sites');
      },
    );

    const unsubTodos = onSnapshot(
      query(collection(db, 'todos'), orderBy('createdAt', 'desc')),
      (snap) => {
        latestTodos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setTodos(latestTodos);
        writeCache(latestSites, latestCompanies, latestTodos);
        markReady('todos');
      },
    );

    return () => {
      unsubCompanies();
      unsubSites();
      unsubTodos();
    };
  }, []);

  // Notes listener — separate, doesn't affect loading state
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'notes'), orderBy('createdAt', 'desc')),
      (snap) => setNotes(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    );
    return () => unsub();
  }, []);

  // 월급 설정 (settings/salary 문서) — 휴대폰 저장본도 같이 유지
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'salary'),
      (snap) => {
        if (!snap.exists()) return;
        const next = { ...DEFAULT_SALARY, ...snap.data() };
        setSalary(next);
        try { localStorage.setItem(SALARY_KEY, JSON.stringify(next)); } catch {}
      },
      () => {},
    );
    return () => unsub();
  }, []);

  // 홈 일정 이미지 (settings/home 문서) — 새로 올리면 주소만 바꿈 (예전 사진은 지우지 않음)
  const [scheduleImageUrl, setScheduleImageUrl] = useState('');
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'home'), (snap) => {
      setScheduleImageUrl(snap.data()?.scheduleImageUrl || '');
    }, () => {});
    return () => unsub();
  }, []);

  const saveScheduleImage = useCallback(async (file) => {
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const fileRef = storageRef(storage, `home/schedule/${Date.now()}.${ext}`);
      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);
      await setDoc(doc(db, 'settings', 'home'), { scheduleImageUrl: url, scheduleImageAt: Date.now() }, { merge: true });
      showToast('일정 이미지가 저장되었습니다');
    } catch {
      showToast('일정 이미지를 올리지 못했습니다');
    }
  }, [showToast]);

  const saveSalary = useCallback(async (data) => {
    const next = { ...salary, ...data };
    setSalary(next);
    try { localStorage.setItem(SALARY_KEY, JSON.stringify(next)); } catch {}
    try {
      await setDoc(doc(db, 'settings', 'salary'), data, { merge: true });
      showToast('월급 설정이 저장되었습니다');
    } catch {
      showToast('이 기기에만 저장되었습니다');
    }
  }, [salary, showToast]);

  // ─── Companies CRUD ────────────────────────────────────────────────────────
  const addCompany = useCallback(async (data) => {
    try {
      await addDoc(collection(db, 'companies'), { ...data, createdAt: Date.now() });
      showToast('업체가 추가되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  // 현장(sites)과 할 일(todos)은 업체를 이름(companyName)으로 연결한다.
  // 그래서 업체명을 바꿀 때는 같은 이름을 가진 현장·할 일도 한 번에 같이 바꿔야 연결이 끊기지 않는다.
  const updateCompany = useCallback(async (data) => {
    const { id, ...rest } = data;
    const oldName = companiesRef.current.find(c => c.id === id)?.name;
    const newName = typeof rest.name === 'string' ? rest.name.trim() : undefined;
    if (newName !== undefined) rest.name = newName;
    const renaming = !!oldName && !!newName && newName !== oldName;

    if (renaming && companiesRef.current.some(c => c.id !== id && c.name === newName)) {
      showToast(`'${newName}' 업체가 이미 있습니다`);
      return;
    }

    try {
      if (!renaming) {
        await setDoc(doc(db, 'companies', id), rest, { merge: true });
        showToast('업체 정보가 수정되었습니다');
        return;
      }

      const [siteSnap, todoSnap] = await Promise.all([
        getDocs(query(collection(db, 'sites'), where('companyName', '==', oldName))),
        getDocs(query(collection(db, 'todos'), where('companyName', '==', oldName))),
      ]);
      const linked = [...siteSnap.docs, ...todoSnap.docs];

      // 한 번에 쓸 수 있는 개수(500) 안에서 나눠 쓴다. 업체 문서는 마지막 묶음에 넣어
      // 중간에 실패해도 업체명이 먼저 바뀌어 현장이 떨어져 나가는 일이 없게 한다.
      const CHUNK = 400;
      for (let i = 0; i < linked.length; i += CHUNK) {
        const batch = writeBatch(db);
        linked.slice(i, i + CHUNK).forEach(d => batch.update(d.ref, { companyName: newName }));
        if (i + CHUNK >= linked.length) batch.set(doc(db, 'companies', id), rest, { merge: true });
        await batch.commit();
      }
      if (linked.length === 0) await setDoc(doc(db, 'companies', id), rest, { merge: true });

      showToast(`업체명이 바뀌었습니다 (현장 ${siteSnap.size}곳 · 할 일 ${todoSnap.size}개 함께 변경)`);
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const deleteCompany = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'companies', id));
      showToast('업체가 삭제되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  // ─── Storage helper ────────────────────────────────────────────────────────
  const uploadSiteImage = useCallback(async (siteId, field, file) => {
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `sites/${siteId}/${field}/${Date.now()}.${ext}`;
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return await getDownloadURL(fileRef);
  }, []);

  // ─── Sites CRUD ────────────────────────────────────────────────────────────
  const addSite = useCallback(async (data) => {
    const { _siteId, ...rest } = data;
    try {
      if (_siteId) {
        await setDoc(doc(db, 'sites', _siteId), { ...rest, createdAt: Date.now() });
      } else {
        await addDoc(collection(db, 'sites'), { ...rest, createdAt: Date.now() });
      }
      showToast('현장이 추가되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const updateSite = useCallback(async (data) => {
    const { id, ...rest } = data;
    try {
      await setDoc(doc(db, 'sites', id), rest, { merge: true });
      showToast('현장 정보가 수정되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const updateSitesOrder = useCallback(async (updates) => {
    try {
      const batch = writeBatch(db);
      updates.forEach(({ id, order }) => {
        batch.set(doc(db, 'sites', id), { order }, { merge: true });
      });
      await batch.commit();
    } catch {}
  }, []);

  const deleteSite = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'sites', id));
      showToast('현장이 삭제되었습니다');
    } catch { showToast('오류가 발생했습니다'); return; }
    try {
      const folder = storageRef(storage, `sites/${id}`);
      const deleteFolder = async (folderRef) => {
        const list = await listAll(folderRef);
        await Promise.all([
          ...list.items.map(item => deleteObject(item).catch(() => {})),
          ...list.prefixes.map(prefix => deleteFolder(prefix)),
        ]);
      };
      await deleteFolder(folder);
    } catch {}
  }, [showToast]);

  // ─── Todos CRUD ────────────────────────────────────────────────────────────
  const addTodo = useCallback(async (data) => {
    try {
      await addDoc(collection(db, 'todos'), { ...data, completed: 'false', createdAt: Date.now() });
      showToast('할 일이 추가되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const toggleTodo = useCallback(async (todo) => {
    const { id, ...rest } = todo;
    const updated = { ...rest, completed: todo.completed === 'true' ? 'false' : 'true' };
    try {
      await setDoc(doc(db, 'todos', id), updated, { merge: true });
    } catch {}
  }, []);

  const editTodo = useCallback(async (data) => {
    const { id, ...rest } = data;
    try {
      await setDoc(doc(db, 'todos', id), rest, { merge: true });
      showToast('할 일이 수정되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const deleteTodo = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'todos', id));
      showToast('할 일이 삭제되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  // ─── Notes CRUD ────────────────────────────────────────────────────────────
  const addNote = useCallback(async (data) => {
    try {
      await addDoc(collection(db, 'notes'), { ...data, createdAt: Date.now(), updatedAt: Date.now() });
      showToast('메모가 추가되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const editNote = useCallback(async (data) => {
    const { id, ...rest } = data;
    try {
      await setDoc(doc(db, 'notes', id), { ...rest, updatedAt: Date.now() }, { merge: true });
      showToast('메모가 수정되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  const deleteNote = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'notes', id));
      showToast('메모가 삭제되었습니다');
    } catch { showToast('오류가 발생했습니다'); }
  }, [showToast]);

  // ─── 수금예정 → 수금완료 일괄 마이그레이션 (최초 1회) ─────────────────────────
  useEffect(() => {
    if (sites.length === 0) return;
    if (localStorage.getItem('migration_sugeumStatus_v1')) return;
    const targets = sites.filter(s => s.status === '수금예정');
    if (targets.length === 0) {
      localStorage.setItem('migration_sugeumStatus_v1', '1');
      return;
    }
    Promise.all(
      targets.map(site => {
        const { id, ...rest } = site;
        return setDoc(doc(db, 'sites', id), { ...rest, status: '수금완료' }, { merge: true });
      })
    ).then(() => localStorage.setItem('migration_sugeumStatus_v1', '1'))
     .catch(() => {});
  }, [sites]);

  const refresh = useCallback(() => new Promise(resolve => setTimeout(resolve, 800)), []);

  return (
    <DataContext.Provider value={{
      sites, companies, todos, notes, loading, toast,
      showToast, refresh,
      uploadSiteImage,
      addSite, updateSite, updateSitesOrder, deleteSite,
      addCompany, updateCompany, deleteCompany,
      addTodo, toggleTodo, editTodo, deleteTodo,
      addNote, editNote, deleteNote,
      salary, saveSalary, synced,
      scheduleImageUrl, saveScheduleImage,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
};
