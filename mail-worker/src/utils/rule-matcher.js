/**
 * 将逗号（中/英文）分隔的关键词字符串解析为小写非空数组
 */
export function parseKeywords(raw) {
	return String(raw || '')
		.split(/[,，]/)
		.map(item => item.trim().toLowerCase())
		.filter(Boolean);
}

/**
 * 判断单封邮件是否命中某条自动归类规则
 * 支持条件：发件人（邮箱/昵称包含）、主题关键词包含、来源标签精确匹配
 * 非空条件参与判定；matchMode='all' 需全部命中，'any' 命中任一即可
 */
export function matchFolderRule(rule, mail) {
	if (!rule || Number(rule.enabled) !== 1) return false;
	if (!rule.folderId || Number(rule.folderId) <= 0) return false;

	const fromKeywords = parseKeywords(rule.matchFrom);
	const subjectKeywords = parseKeywords(rule.matchSubject);
	const sourceTarget = String(rule.matchSource || '').trim().toLowerCase();

	const checks = [];

	if (fromKeywords.length > 0) {
		const fromPool = `${mail.sendEmail || ''} ${mail.name || ''} ${mail.senderEmail || ''}`.toLowerCase();
		checks.push(fromKeywords.some(kw => fromPool.includes(kw)));
	}

	if (subjectKeywords.length > 0) {
		const subjectText = String(mail.subject || '').toLowerCase();
		checks.push(subjectKeywords.some(kw => subjectText.includes(kw)));
	}

	if (sourceTarget) {
		const mailSource = String(mail.source || 'direct').trim().toLowerCase() || 'direct';
		checks.push(mailSource === sourceTarget);
	}

	// 未配置任何条件的空规则绝不自动命中
	if (checks.length === 0) return false;

	const mode = String(rule.matchMode || 'all').toLowerCase();
	return mode === 'any' ? checks.some(Boolean) : checks.every(Boolean);
}

/**
 * 按 priority ASC, ruleId ASC 顺序评估规则列表，命中第一条即刻停止（First-Match-Wins）
 */
export function findMatchingFolderId(rules, mail) {
	if (!Array.isArray(rules) || rules.length === 0) return 0;

	const sorted = [...rules].sort((a, b) => {
		const pDiff = Number(a.priority ?? 100) - Number(b.priority ?? 100);
		if (pDiff !== 0) return pDiff;
		return Number(a.ruleId ?? 0) - Number(b.ruleId ?? 0);
	});

	for (const rule of sorted) {
		if (matchFolderRule(rule, mail)) {
			return Number(rule.folderId);
		}
	}

	return 0;
}
