/**
 * Theme Manager - 三套视觉主题（木质/深色/简约）
 */

const GO_THEMES = {
    wood: {
        name: '木质',
        key: 'wood',
        '--bg-primary':      '#2C1810',
        '--bg-secondary':    '#1A1208',
        '--bg-card':         '#3D2214',
        '--bg-card-hover':   '#4A2A1A',
        '--board-bg':        '#C8A96E',
        '--board-bg2':       '#B5924A',
        '--board-line':      '#5C3D1E',
        '--board-shadow':    'rgba(0,0,0,0.5)',
        '--star-color':      '#4A2A0A',
        '--text-primary':    '#F0E6D3',
        '--text-secondary':  '#B8A090',
        '--text-muted':      '#8A7A6A',
        '--accent':          '#C8A96E',
        '--accent-hover':    '#D4B878',
        '--accent-danger':   '#C0392B',
        '--accent-success':  '#27AE60',
        '--accent-info':     '#3498DB',
        '--last-move-color': 'rgba(220, 50, 50, 0.8)',
        '--highlight':       'rgba(255, 215, 100, 0.4)',
        '--btn-bg':          '#8B5E3C',
        '--btn-hover':       '#A0724A',
        '--stone-black1':    '#444',
        '--stone-black2':    '#000',
        '--stone-white1':    '#F5F5F5',
        '--stone-white2':    '#D0D0D0',
        '--timer-danger':    '#E74C3C',
        '--border':          'rgba(200,169,110,0.2)',
    },
    dark: {
        name: '夜间',
        key: 'dark',
        '--bg-primary':      '#0F1A1A',
        '--bg-secondary':    '#080F0F',
        '--bg-card':         '#1A2828',
        '--bg-card-hover':   '#223535',
        '--board-bg':        '#1E2A2A',
        '--board-bg2':       '#1A2424',
        '--board-line':      '#3A5A5A',
        '--board-shadow':    'rgba(0,229,204,0.15)',
        '--star-color':      '#2A5A5A',
        '--text-primary':    '#C8E6E0',
        '--text-secondary':  '#7AA8A0',
        '--text-muted':      '#4A7070',
        '--accent':          '#00E5CC',
        '--accent-hover':    '#00F5DC',
        '--accent-danger':   '#FF4757',
        '--accent-success':  '#2ED573',
        '--accent-info':     '#1E90FF',
        '--last-move-color': 'rgba(0,229,204,0.9)',
        '--highlight':       'rgba(0,229,204,0.2)',
        '--btn-bg':          '#00897B',
        '--btn-hover':       '#00A896',
        '--stone-black1':    '#333',
        '--stone-black2':    '#111',
        '--stone-white1':    '#F0F0F0',
        '--stone-white2':    '#C8C8C8',
        '--timer-danger':    '#FF4757',
        '--border':          'rgba(0,229,204,0.15)',
    },
    minimal: {
        name: '简约',
        key: 'minimal',
        '--bg-primary':      '#F5F5F5',
        '--bg-secondary':    '#EBEBEB',
        '--bg-card':         '#FFFFFF',
        '--bg-card-hover':   '#F0F0F0',
        '--board-bg':        '#FAFAFA',
        '--board-bg2':       '#F0F0F0',
        '--board-line':      '#CCCCCC',
        '--board-shadow':    'rgba(0,0,0,0.1)',
        '--star-color':      '#999',
        '--text-primary':    '#1A1A1A',
        '--text-secondary':  '#555',
        '--text-muted':      '#999',
        '--accent':          '#333',
        '--accent-hover':    '#555',
        '--accent-danger':   '#E53935',
        '--accent-success':  '#43A047',
        '--accent-info':     '#1976D2',
        '--last-move-color': 'rgba(220, 50, 50, 0.7)',
        '--highlight':       'rgba(51,51,51,0.1)',
        '--btn-bg':          '#333',
        '--btn-hover':       '#555',
        '--stone-black1':    '#444',
        '--stone-black2':    '#000',
        '--stone-white1':    '#FFF',
        '--stone-white2':    '#DDD',
        '--timer-danger':    '#E53935',
        '--border':          'rgba(0,0,0,0.1)',
    }
};

class ThemeManager {
    constructor() {
        this.current = localStorage.getItem('go-theme') || 'wood';
        this.apply(this.current);
    }

    apply(themeKey) {
        const theme = GO_THEMES[themeKey];
        if (!theme) return;
        this.current = themeKey;
        const root = document.documentElement;
        for (const [key, val] of Object.entries(theme)) {
            if (key.startsWith('--')) {
                root.style.setProperty(key, val);
            }
        }
        document.documentElement.setAttribute('data-theme', themeKey);
        localStorage.setItem('go-theme', themeKey);
        // 触发主题切换事件
        window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: themeKey } }));
    }

    getTheme(key) {
        return GO_THEMES[key] || GO_THEMES.wood;
    }

    getAll() {
        return GO_THEMES;
    }

    getCurrent() {
        return this.current;
    }
}

window.ThemeManager = ThemeManager;
window.GO_THEMES = GO_THEMES;
