import http from '@/axios/index.js';

export function emailList(accountId, allReceive, emailId, timeSort, size, type, full, searchParams = {}, folderId = 0) {
    const {type: searchType, text, startDate, endDate, source} = searchParams
    return http.get('/email/list', {params: {accountId, allReceive, emailId, timeSort, size, type, full, searchType, text, startDate, endDate, source, folderId}})
}

export function emailDelete(emailIds) {
    return http.delete('/email/delete?emailIds=' + emailIds)
}

export function emailLatest(emailId, accountId, allReceive, folderId = 0) {
    return http.get('/email/latest', {params: {emailId, accountId, allReceive, folderId}, noMsg: true, timeout: 35 * 1000})
}

export function emailRead(emailIds) {
    return http.put('/email/read', {emailIds})
}

export function emailMove(emailIds, folderId) {
    return http.put('/email/move', {emailIds, folderId})
}

export function emailTranslate(emailId, targetLang) {
    return http.post('/email/translate', {emailId, targetLang}, {timeout: 180 * 1000, noMsg: true})
}

export function emailSend(form,progress) {
    return http.post('/email/send', form,{
        onUploadProgress: (e) => {
            progress(e)
        },
        noMsg: true
    })
}
