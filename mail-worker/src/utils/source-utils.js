export const EMAIL_SOURCES = ['direct', 'gmail', 'hotmail', 'icloud'];

const VALID_SOURCE_SET = new Set(EMAIL_SOURCES);

/**
 * 规范化查询参数中的来源筛选值
 */
export function normalizeSourceFilter(source) {
	const value = String(source || '').trim().toLowerCase();
	return VALID_SOURCE_SET.has(value) ? value : '';
}

/**
 * 从邮件头列表中提取指定头的值（兼容 PostalMime headers 数组或 Headers 对象）
 */
function collectHeaderValues(headers) {
	if (!headers) return '';
	const targetKeys = new Set([
		'x-forwarded-for',
		'x-forwarded-to',
		'delivered-to',
		'return-path',
		'x-original-to',
		'resent-from',
		'x-ms-exchange-organization-authsource'
	]);
	const values = [];

	if (Array.isArray(headers)) {
		for (const item of headers) {
			const key = String(item?.key || '').toLowerCase();
			if (targetKeys.has(key) && item?.value) {
				values.push(String(item.value).toLowerCase());
			}
		}
	} else if (typeof headers.forEach === 'function') {
		headers.forEach((value, key) => {
			if (targetKeys.has(String(key || '').toLowerCase()) && value) {
				values.push(String(value).toLowerCase());
			}
		});
	}

	return values.join(' ');
}

/**
 * 根据收件专用地址、信封发件人及转发头自动识别邮件来源
 * 优先级：1) 专用收件地址前缀/子地址 -> 2) 转发信封/邮件头特征 -> 3) 默认 direct
 */
export function resolveEmailSource({ toEmail = '', senderEmail = '', headers = null } = {}) {
	const toLower = String(toEmail || '').trim().toLowerCase();
	const localPart = toLower.split('@')[0] || '';

	// 1. 优先匹配专用收件地址（如 gmail@、me+gmail@、gmail-in@ 等）
	if (localPart === 'gmail' || localPart.endsWith('+gmail') || localPart.startsWith('gmail-') || localPart.startsWith('gmail_')) {
		return 'gmail';
	}
	if (
		localPart === 'hotmail' ||
		localPart === 'outlook' ||
		localPart.endsWith('+hotmail') ||
		localPart.endsWith('+outlook') ||
		localPart.startsWith('hotmail-') ||
		localPart.startsWith('hotmail_') ||
		localPart.startsWith('outlook-')
	) {
		return 'hotmail';
	}
	if (localPart === 'icloud' || localPart.endsWith('+icloud') || localPart.startsWith('icloud-') || localPart.startsWith('icloud_')) {
		return 'icloud';
	}

	// 2. 兜底匹配信封发件人（SRS 转发特征）与邮件转发头
	const envelope = String(senderEmail || '').trim().toLowerCase();
	const headerBlob = collectHeaderValues(headers);
	const combined = `${envelope} ${headerBlob}`;

	if (envelope.includes('+caf_=') && (envelope.endsWith('@gmail.com') || envelope.endsWith('@googlemail.com'))) {
		return 'gmail';
	}
	if (/@(gmail|googlemail)\.com\b/.test(headerBlob)) {
		return 'gmail';
	}
	if (/@(hotmail|outlook|live)\.com\b/.test(combined) || headerBlob.includes('.protection.outlook.com')) {
		return 'hotmail';
	}
	if (/@(icloud|me|mac)\.com\b/.test(combined) || headerBlob.includes('.icloud.com')) {
		return 'icloud';
	}

	return 'direct';
}
