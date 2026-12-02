import { defineStore } from 'pinia';
import { folderList, folderRuleList } from '@/request/folder.js';

export const useFolderStore = defineStore('folder', {
    state: () => ({
        folders: [],
        rules: [],
        currentFolderId: 0,
        managerVisible: false,
        managerTab: 'folders',
        loading: false,
    }),
    getters: {
        currentFolder(state) {
            if (!state.currentFolderId) return null;
            return state.folders.find(f => f.folderId === state.currentFolderId) || null;
        },
    },
    actions: {
        async fetchFolders() {
            try {
                this.loading = true;
                const list = await folderList();
                this.folders = Array.isArray(list) ? list : [];
                // 若当前选中的文件夹已被删除，安全回退到收件箱
                if (this.currentFolderId > 0 && !this.folders.some(f => f.folderId === this.currentFolderId)) {
                    this.currentFolderId = 0;
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },
        async fetchRules() {
            try {
                const list = await folderRuleList();
                this.rules = Array.isArray(list) ? list : [];
            } catch (e) {
                console.error(e);
            }
        },
        selectFolder(folderId) {
            this.currentFolderId = Number(folderId) || 0;
        },
        openManager(tab = 'folders') {
            this.managerTab = tab;
            this.managerVisible = true;
            this.fetchFolders();
            this.fetchRules();
        },
    },
});
