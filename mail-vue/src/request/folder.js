import http from '@/axios/index.js';

export function folderList() {
    return http.get('/folder/list');
}

export function folderAdd(params) {
    return http.post('/folder/add', params);
}

export function folderUpdate(params) {
    return http.put('/folder/update', params);
}

export function folderDelete(folderId) {
    return http.delete('/folder/delete', { params: { folderId } });
}

export function folderRuleList() {
    return http.get('/folder/rule/list');
}

export function folderRuleAdd(params) {
    return http.post('/folder/rule/add', params);
}

export function folderRuleUpdate(params) {
    return http.put('/folder/rule/update', params);
}

export function folderRuleDelete(ruleId) {
    return http.delete('/folder/rule/delete', { params: { ruleId } });
}

export function folderRuleReorder(ruleIds) {
    return http.put('/folder/rule/reorder', { ruleIds });
}

export function folderRuleApply() {
    return http.post('/folder/rule/apply');
}
