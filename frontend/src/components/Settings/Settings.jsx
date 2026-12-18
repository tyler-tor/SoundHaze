import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useNavigate } from 'react-router-dom';
import { HiLockClosed } from 'react-icons/hi';
import {
    updateProfile, updateProfilePicture, removeProfilePicture, changePassword, deleteAccount
} from '../../store/session';
import { getErrorMessages } from '../../store/csrf';
import { Cover, usePageTitle } from '../common';
import './Settings.css';

// Account settings: profile, picture, password, delete. The shared demo
// account sees its details but every control is disabled (the API refuses
// changes to it too: routes/api/account.js).

// Errors (announced, like the other forms) and a success line.
const Messages = ({ errors, success }) => (
    <>
        <ul className='error-list' aria-live='polite'>
            {errors.map((err) => <li key={err}>{err}</li>)}
        </ul>
        <p className='settings-success' role='status'>{success}</p>
    </>
);

// Small helper: run an async action, collect error messages, show success.
const useAction = () => {
    const [errors, setErrors] = useState([]);
    const [success, setSuccess] = useState('');
    const [busy, setBusy] = useState(false);
    const run = async (action, successText) => {
        setBusy(true);
        setErrors([]);
        setSuccess('');
        try {
            await action();
            setSuccess(successText);
            return true;
        } catch (res) {
            setErrors(await getErrorMessages(res));
            return false;
        } finally {
            setBusy(false);
        }
    };
    return { errors, setErrors, success, busy, run };
};

const ProfileSection = ({ user, readOnly }) => {
    const dispatch = useDispatch();
    const [username, setUsername] = useState(user.username);
    const [email, setEmail] = useState(user.email);
    const [firstName, setFirstName] = useState(user.firstName || '');
    const [lastName, setLastName] = useState(user.lastName || '');
    const { errors, success, busy, run } = useAction();

    const onSubmit = (e) => {
        e.preventDefault();
        run(() => dispatch(updateProfile({ username, email, firstName, lastName })), 'Profile saved.');
    };

    return (
        <section className='settings-card' aria-labelledby='settings-profile'>
            <h2 id='settings-profile'>Profile</h2>
            <form className='form' onSubmit={onSubmit}>
                <fieldset className='settings-fieldset form' disabled={readOnly}>
                    <label className='field'>
                        Username
                        <input type='text' autoComplete='username' required minLength={4} maxLength={30}
                            value={username} onChange={(e) => setUsername(e.target.value)} />
                    </label>
                    <label className='field'>
                        Email
                        <input type='email' autoComplete='email' required maxLength={256}
                            value={email} onChange={(e) => setEmail(e.target.value)} />
                    </label>
                    <div className='settings-row'>
                        <label className='field'>
                            First name <span className='hint'>(optional)</span>
                            <input type='text' autoComplete='given-name' maxLength={30}
                                value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                        </label>
                        <label className='field'>
                            Last name <span className='hint'>(optional)</span>
                            <input type='text' autoComplete='family-name' maxLength={30}
                                value={lastName} onChange={(e) => setLastName(e.target.value)} />
                        </label>
                    </div>
                    <Messages errors={errors} success={success} />
                    <div>
                        <button type='submit' className='btn btn-primary' disabled={busy}>
                            {busy ? 'Saving...' : 'Save profile'}
                        </button>
                    </div>
                </fieldset>
            </form>
        </section>
    );
};

const PictureSection = ({ user, readOnly }) => {
    const dispatch = useDispatch();
    const [file, setFile] = useState(null);
    const fileInput = useRef(null);
    const { errors, success, busy, run } = useAction();
    // The API returns the default avatar URL when no picture is set.
    const hasOwnPicture = user.previewImage && !/default-avatar/.test(user.previewImage);

    const onSubmit = async (e) => {
        e.preventDefault();
        if (!file) return;
        const ok = await run(() => dispatch(updateProfilePicture(file)), 'Profile picture updated.');
        if (ok) {
            setFile(null);
            if (fileInput.current) fileInput.current.value = '';
        }
    };

    return (
        <section className='settings-card' aria-labelledby='settings-picture'>
            <h2 id='settings-picture'>Profile picture</h2>
            <form className='form' onSubmit={onSubmit}>
                <fieldset className='settings-fieldset form' disabled={readOnly}>
                    <div className='settings-picture'>
                        <Cover src={user.previewImage} label={user.username} size={96}
                            alt='Your current profile picture' className='settings-avatar' />
                        <label className='field'>
                            New picture <span className='hint'>JPEG, PNG or WebP, up to 5 MB</span>
                            <input ref={fileInput} type='file' accept='image/jpeg,image/png,image/webp'
                                onChange={(e) => setFile(e.target.files[0] || null)} />
                        </label>
                    </div>
                    <Messages errors={errors} success={success} />
                    <div className='row'>
                        <button type='submit' className='btn btn-primary' disabled={busy || !file}>
                            {busy ? 'Uploading...' : 'Upload picture'}
                        </button>
                        {hasOwnPicture && (
                            <button type='button' className='btn btn-ghost' disabled={busy}
                                onClick={() => run(() => dispatch(removeProfilePicture()), 'Profile picture removed.')}>
                                Remove picture
                            </button>
                        )}
                    </div>
                </fieldset>
            </form>
        </section>
    );
};

const PasswordSection = ({ readOnly }) => {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [repeat, setRepeat] = useState('');
    const { errors, setErrors, success, busy, run } = useAction();

    const onSubmit = async (e) => {
        e.preventDefault();
        if (next !== repeat) {
            setErrors(['New passwords do not match.']);
            return;
        }
        const ok = await run(() => changePassword(current, next), 'Password changed.');
        if (ok) {
            setCurrent('');
            setNext('');
            setRepeat('');
        }
    };

    return (
        <section className='settings-card' aria-labelledby='settings-password'>
            <h2 id='settings-password'>Password</h2>
            <form className='form' onSubmit={onSubmit}>
                <fieldset className='settings-fieldset form' disabled={readOnly}>
                    <label className='field'>
                        Current password
                        <input type='password' autoComplete='current-password' required
                            value={current} onChange={(e) => setCurrent(e.target.value)} />
                    </label>
                    <div className='settings-row'>
                        <label className='field'>
                            New password <span className='hint'>6 characters or more</span>
                            <input type='password' autoComplete='new-password' required minLength={6}
                                value={next} onChange={(e) => setNext(e.target.value)} />
                        </label>
                        <label className='field'>
                            Repeat new password
                            <input type='password' autoComplete='new-password' required
                                value={repeat} onChange={(e) => setRepeat(e.target.value)} />
                        </label>
                    </div>
                    <Messages errors={errors} success={success} />
                    <div>
                        <button type='submit' className='btn btn-primary' disabled={busy}>
                            {busy ? 'Changing...' : 'Change password'}
                        </button>
                    </div>
                </fieldset>
            </form>
        </section>
    );
};

const DeleteSection = ({ readOnly }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [confirming, setConfirming] = useState(false);
    const [password, setPassword] = useState('');
    const passwordRef = useRef(null);
    const { errors, setErrors, busy, run } = useAction();

    // Move focus to the password box when the confirm step opens.
    useEffect(() => { if (confirming) passwordRef.current?.focus(); }, [confirming]);

    const onSubmit = async (e) => {
        e.preventDefault();
        const ok = await run(() => dispatch(deleteAccount(password)), '');
        if (ok) navigate('/', { replace: true });
    };

    return (
        <section className='settings-card settings-danger' aria-labelledby='settings-delete'>
            <h2 id='settings-delete'>Delete account</h2>
            <p className='muted'>
                Permanently deletes your account with all of your songs, albums, playlists and comments.
                This can't be undone.
            </p>
            {!confirming ? (
                <div>
                    <button type='button' className='btn btn-danger' disabled={readOnly}
                        onClick={() => setConfirming(true)}>
                        Delete my account...
                    </button>
                </div>
            ) : (
                <form className='form' onSubmit={onSubmit}>
                    <label className='field'>
                        Enter your password to confirm
                        <input ref={passwordRef} type='password' autoComplete='current-password' required
                            value={password} onChange={(e) => setPassword(e.target.value)} />
                    </label>
                    <Messages errors={errors} success='' />
                    <div className='row'>
                        <button type='button' className='btn btn-ghost' disabled={busy}
                            onClick={() => { setConfirming(false); setPassword(''); setErrors([]); }}>
                            Cancel
                        </button>
                        <button type='submit' className='btn btn-danger' disabled={busy}>
                            {busy ? 'Deleting...' : 'Permanently delete account'}
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
};

const Settings = () => {
    usePageTitle('Account settings');
    const user = useSelector((state) => state.session.user);

    if (!user) return <Navigate to='/' replace />;
    const readOnly = Boolean(user.isDemo);

    return (
        <div className='page settings-page'>
            <header className='page-header'>
                <div>
                    <h1>Account settings</h1>
                    <p className='lede'>Your profile, picture and password.</p>
                </div>
            </header>
            {readOnly && (
                <p className='settings-demo' role='note'>
                    <HiLockClosed aria-hidden='true' />
                    <span>
                        You're using the shared demo account, so these settings are read-only.
                        Sign up for your own account to edit your profile, picture and password.
                    </span>
                </p>
            )}
            <div className='settings-stack'>
                <ProfileSection user={user} readOnly={readOnly} />
                <PictureSection user={user} readOnly={readOnly} />
                <PasswordSection readOnly={readOnly} />
                <DeleteSection readOnly={readOnly} />
            </div>
        </div>
    );
};

export default Settings;
