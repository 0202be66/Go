/**
 * SGF (Smart Game Format) 导出/导入模块
 * SGF 文件格式：https://www.red-bean.com/sgf/
 */

class SGFExporter {
    constructor(engine) {
        this.engine = engine;
    }

    /**
     * 将棋谱导出为 SGF 格式
     * @returns {string} SGF 格式字符串
     */
    export() {
        const size = this.engine.size;
        const record = this.engine.moveRecord;
        
        // SGF 头部信息
        const header = `(;GM[1]FF[4]CA[UTF-8]AP[禅意围棋:1.0]ST[2]
SZ[${size}]KM[6.5]PB[黑棋]PW[白棋]
`;

        // 转换落子记录为 SGF 节点
        let sgfNodes = '';
        for (const move of record) {
            if (move.isPass) {
                sgfNodes += ';';
            } else {
                const [r, c] = this.engine.getCoords(move.idx);
                const colChar = String.fromCharCode(97 + c);
                const rowChar = String.fromCharCode(97 + r);
                const colorChar = move.color === 1 ? 'B' : 'W';
                sgfNodes += `;${colorChar}[${colChar}${rowChar}]`;
            }
        }

        return header + sgfNodes + ')';
    }

    /**
     * 从 SGF 字符串导入棋局
     * @param {string} sgfContent - SGF 格式内容
     * @returns {Object} { success: boolean, moves: Array, error?: string }
     */
    import(sgfContent) {
        try {
            // 提取棋盘尺寸
            const sizeMatch = sgfContent.match(/SZ\[(\d+)\]/);
            const size = sizeMatch ? parseInt(sizeMatch[1]) : 19;

            // 提取落子记录
            const moves = [];
            const moveRegex = /;([BW])\[([a-z]{2})\]/g;
            let match;

            while ((match = moveRegex.exec(sgfContent)) !== null) {
                const color = match[1] === 'B' ? 1 : 2;
                const col = match[2].charCodeAt(0) - 97;
                const row = match[2].charCodeAt(1) - 97;
                const idx = row * size + col;
                moves.push({ idx, color, isPass: false });
            }

            return { success: true, size, moves };
        } catch (e) {
            return { success: false, error: e.message };
        }
    }

    /**
     * 下载 SGF 文件
     * @param {string} filename - 文件名
     */
    download(filename = 'game.sgf') {
        const sgf = this.export();
        const blob = new Blob([sgf], { type: 'application/x-go-sgf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    /**
     * 从文件读取 SGF
     * @param {File} file - 文件对象
     * @returns {Promise<Object>}
     */
    async readFromFile(file) {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(this.import(e.target.result));
            reader.onerror = () => resolve({ success: false, error: '文件读取失败' });
            reader.readAsText(file);
        });
    }
}

// 导出供其他模块使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SGFExporter };
}
