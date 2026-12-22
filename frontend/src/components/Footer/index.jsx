import { FaGithub, FaLinkedin, FaMusic } from 'react-icons/fa';
import { FiMonitor, FiMoon, FiSun } from 'react-icons/fi';
import { useTheme } from '../../context/Theme';
import './footer.css';

const THEME_OPTIONS = [
    { value: 'system', label: 'System', Icon: FiMonitor },
    { value: 'light', label: 'Light', Icon: FiSun },
    { value: 'dark', label: 'Dark', Icon: FiMoon },
];

// Small site footer: about line, colour theme switch, links.
const Footer = () => {
    const { theme, setTheme } = useTheme();
    return (
    <footer className='site-footer'>
        <p className='muted'>SoundHaze is a portfolio project. Upload, listen, and build playlists.</p>
        <div className='segmented site-footer-theme' role='group' aria-label='Colour theme'>
            {THEME_OPTIONS.map(({ value, label, Icon }) => (
                <button key={value} type='button' aria-pressed={theme === value} onClick={() => setTheme(value)}
                    title={value === 'system' ? 'Follow your device setting' : `${label} theme`}>
                    <Icon aria-hidden='true' /><span>{label}</span>
                </button>
            ))}
        </div>
        <ul className='site-footer-links'>
            <li>
                {/* The demo music is Creative Commons licensed: who made it and under which license.
                    Points at the deployed branch; change to main when modernize is merged. */}
                <a href='https://github.com/tyler-tor/SoundHaze/blob/modernize/MUSIC_CREDITS.md' target='_blank' rel='noreferrer'>
                    <FaMusic aria-hidden='true' /> Music credits
                </a>
            </li>
            <li>
                <a href='https://github.com/tyler-tor' target='_blank' rel='noreferrer'>
                    <FaGithub aria-hidden='true' /> GitHub
                </a>
            </li>
            <li>
                <a href='https://www.linkedin.com/in/derek-torrero-02823018a' target='_blank' rel='noreferrer'>
                    <FaLinkedin aria-hidden='true' /> LinkedIn
                </a>
            </li>
        </ul>
    </footer>
    );
};

export default Footer;
