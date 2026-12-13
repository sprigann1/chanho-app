import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';

// 로그인한 뒤에만 앱(데이터 연결)을 보여준다. 계정은 Firebase 콘솔에서 직접 만든 1개뿐이고,
// 이 화면에는 가입 기능이 없다. 한 번 로그인하면 휴대폰에 유지된다.
const ERRORS = {
  'auth/invalid-credential':    '이메일 또는 비밀번호가 맞지 않아요',
  'auth/wrong-password':        '이메일 또는 비밀번호가 맞지 않아요',
  'auth/user-not-found':        '이메일 또는 비밀번호가 맞지 않아요',
  'auth/invalid-email':         '이메일 형식이 올바르지 않아요',
  'auth/too-many-requests':     '시도가 너무 많아요. 잠시 후 다시 해 주세요',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요',
};

export default function LoginGate({ children }) {
  const [user, setUser]         = useState(undefined); // undefined = 확인 중, null = 로그아웃
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [busy, setBusy]         = useState(false);

  useEffect(() => onAuthStateChanged(auth, u => setUser(u)), []);

  if (user === undefined) {
    return <div style={{ minHeight: '100dvh', background: 'var(--bg)' }} />;
  }
  if (user) return children;

  const submit = async e => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('이메일과 비밀번호를 입력해 주세요'); return; }
    setBusy(true); setError('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(ERRORS[err.code] || '로그인하지 못했어요. 다시 시도해 주세요');
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh', background: 'var(--bg)', display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: '24px',
    }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 360 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 24px', color: 'var(--text)' }}>로그인</h1>
        <div className="form-group">
          <label className="form-label" htmlFor="login-email">이메일</label>
          <input id="login-email" className="form-input" type="email" autoComplete="username"
            inputMode="email" autoCapitalize="none" value={email}
            onChange={e => { setEmail(e.target.value); setError(''); }} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="login-password">비밀번호</label>
          <input id="login-password" className="form-input" type="password" autoComplete="current-password"
            value={password} onChange={e => { setPassword(e.target.value); setError(''); }} />
        </div>
        {error && <p role="alert" style={{ color: 'var(--danger, #F04452)', fontSize: 14, margin: '4px 0 12px' }}>{error}</p>}
        <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
          {busy ? '로그인 중…' : '로그인'}
        </button>
      </form>
    </div>
  );
}
