import orm from '../entity/orm';
import folder from '../entity/folder';
import folderRule from '../entity/folder-rule';
import email from '../entity/email';
import BizError from '../error/biz-error';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { emailConst, isDel } from '../const/entity-const';
import { normalizeSourceFilter } from '../utils/source-utils';
import { findMatchingFolderId } from '../utils/rule-matcher';

const folderService = {
	async listFolders(c, userId) {
		const folders = await orm(c)
			.select()
			.from(folder)
			.where(and(eq(folder.userId, userId), eq(folder.isDel, isDel.NORMAL)))
			.orderBy(asc(folder.sort), asc(folder.folderId))
			.all();

		if (folders.length === 0) {
			return [];
		}

		// 单次聚合统计每个自定义文件夹的邮件总数与未读数
		const stats = await orm(c)
			.select({
				folderId: email.folderId,
				emailCount: sql`count(*)`,
				unreadCount: sql`sum(CASE WHEN ${email.unread} = 0 THEN 1 ELSE 0 END)`
			})
			.from(email)
			.where(
				and(
					eq(email.userId, userId),
					eq(email.type, emailConst.type.RECEIVE),
					eq(email.isDel, isDel.NORMAL),
					sql`${email.folderId} > 0`
				)
			)
			.groupBy(email.folderId)
			.all();

		const statMap = new Map(
			stats.map(s => [
				Number(s.folderId),
				{ emailCount: Number(s.emailCount || 0), unreadCount: Number(s.unreadCount || 0) }
			])
		);

		return folders.map(f => ({
			...f,
			emailCount: statMap.get(f.folderId)?.emailCount || 0,
			unreadCount: statMap.get(f.folderId)?.unreadCount || 0
		}));
	},

	async selectFolderById(c, folderId, userId) {
		return orm(c)
			.select()
			.from(folder)
			.where(
				and(
					eq(folder.folderId, Number(folderId)),
					eq(folder.userId, userId),
					eq(folder.isDel, isDel.NORMAL)
				)
			)
			.get();
	},

	async createFolder(c, params, userId) {
		const name = String(params?.name || '').trim();
		const color = String(params?.color || '#409eff').trim().slice(0, 32);

		if (!name) {
			throw new BizError('文件夹名称不能为空');
		}
		if (name.length > 30) {
			throw new BizError('文件夹名称不能超过 30 个字符');
		}

		const exists = await orm(c)
			.select()
			.from(folder)
			.where(
				and(
					eq(folder.userId, userId),
					eq(folder.isDel, isDel.NORMAL),
					sql`${folder.name} COLLATE NOCASE = ${name}`
				)
			)
			.get();

		if (exists) {
			throw new BizError('已存在同名文件夹');
		}

		const countRow = await orm(c)
			.select({ total: sql`count(*)` })
			.from(folder)
			.where(and(eq(folder.userId, userId), eq(folder.isDel, isDel.NORMAL)))
			.get();

		const sort = Number(countRow?.total || 0) * 10;

		return orm(c)
			.insert(folder)
			.values({ userId, name, color, sort })
			.returning()
			.get();
	},

	async updateFolder(c, params, userId) {
		const folderId = Number(params?.folderId);
		const name = String(params?.name || '').trim();
		const color = params?.color !== undefined ? String(params.color || '').trim().slice(0, 32) : undefined;

		if (!folderId) {
			throw new BizError('缺少文件夹 ID');
		}
		if (!name) {
			throw new BizError('文件夹名称不能为空');
		}
		if (name.length > 30) {
			throw new BizError('文件夹名称不能超过 30 个字符');
		}

		const current = await this.selectFolderById(c, folderId, userId);
		if (!current) {
			throw new BizError('文件夹不存在');
		}

		const dup = await orm(c)
			.select()
			.from(folder)
			.where(
				and(
					eq(folder.userId, userId),
					eq(folder.isDel, isDel.NORMAL),
					sql`${folder.name} COLLATE NOCASE = ${name}`,
					sql`${folder.folderId} != ${folderId}`
				)
			)
			.get();

		if (dup) {
			throw new BizError('已存在同名文件夹');
		}

		const patch = { name };
		if (color !== undefined) patch.color = color;

		return orm(c)
			.update(folder)
			.set(patch)
			.where(and(eq(folder.folderId, folderId), eq(folder.userId, userId)))
			.returning()
			.get();
	},

	async deleteFolder(c, params, userId) {
		const folderId = Number(params?.folderId);
		if (!folderId) {
			throw new BizError('缺少文件夹 ID');
		}

		const current = await this.selectFolderById(c, folderId, userId);
		if (!current) {
			throw new BizError('文件夹不存在');
		}

		// 1. 将该文件夹内所有邮件安全退回收件箱（folder_id = 0），绝不删信
		await orm(c)
			.update(email)
			.set({ folderId: 0 })
			.where(and(eq(email.userId, userId), eq(email.folderId, folderId)))
			.run();

		// 2. 删除指向该文件夹的自动归类规则
		await orm(c)
			.delete(folderRule)
			.where(and(eq(folderRule.userId, userId), eq(folderRule.folderId, folderId)))
			.run();

		// 3. 软删文件夹本身
		await orm(c)
			.update(folder)
			.set({ isDel: isDel.DELETE })
			.where(and(eq(folder.folderId, folderId), eq(folder.userId, userId)))
			.run();
	},

	async listRules(c, userId) {
		const rows = await orm(c)
			.select({
				ruleId: folderRule.ruleId,
				userId: folderRule.userId,
				folderId: folderRule.folderId,
				name: folderRule.name,
				matchMode: folderRule.matchMode,
				matchFrom: folderRule.matchFrom,
				matchSubject: folderRule.matchSubject,
				matchSource: folderRule.matchSource,
				priority: folderRule.priority,
				enabled: folderRule.enabled,
				createTime: folderRule.createTime,
				folderName: folder.name,
				folderColor: folder.color
			})
			.from(folderRule)
			.innerJoin(
				folder,
				and(eq(folder.folderId, folderRule.folderId), eq(folder.isDel, isDel.NORMAL))
			)
			.where(eq(folderRule.userId, userId))
			.orderBy(asc(folderRule.priority), asc(folderRule.ruleId))
			.all();

		return rows;
	},

	validateRuleParams(params) {
		const folderId = Number(params?.folderId);
		const name = String(params?.name || '').trim().slice(0, 50);
		const matchMode = String(params?.matchMode || 'all').toLowerCase() === 'any' ? 'any' : 'all';
		const matchFrom = String(params?.matchFrom || '').trim().slice(0, 500);
		const matchSubject = String(params?.matchSubject || '').trim().slice(0, 500);
		const matchSource = normalizeSourceFilter(params?.matchSource);
		const enabled = Number(params?.enabled ?? 1) === 0 ? 0 : 1;

		if (!folderId) {
			throw new BizError('请选择目标文件夹');
		}
		if (!matchFrom && !matchSubject && !matchSource) {
			throw new BizError('请至少填写一项匹配条件（发件人、主题关键词或来源标签）');
		}

		return { folderId, name, matchMode, matchFrom, matchSubject, matchSource, enabled };
	},

	async createRule(c, params, userId) {
		const clean = this.validateRuleParams(params);
		const targetFolder = await this.selectFolderById(c, clean.folderId, userId);
		if (!targetFolder) {
			throw new BizError('目标文件夹不存在');
		}

		const maxRow = await orm(c)
			.select({ maxP: sql`coalesce(max(${folderRule.priority}), 0)` })
			.from(folderRule)
			.where(eq(folderRule.userId, userId))
			.get();

		const priority = Number.isFinite(Number(params?.priority)) && params?.priority !== '' && params?.priority !== undefined
			? Number(params.priority)
			: Number(maxRow?.maxP || 0) + 10;

		return orm(c)
			.insert(folderRule)
			.values({
				userId,
				...clean,
				priority
			})
			.returning()
			.get();
	},

	async updateRule(c, params, userId) {
		const ruleId = Number(params?.ruleId);
		if (!ruleId) {
			throw new BizError('缺少规则 ID');
		}

		const existing = await orm(c)
			.select()
			.from(folderRule)
			.where(and(eq(folderRule.ruleId, ruleId), eq(folderRule.userId, userId)))
			.get();

		if (!existing) {
			throw new BizError('规则不存在');
		}

		const clean = this.validateRuleParams({ ...existing, ...params });
		const targetFolder = await this.selectFolderById(c, clean.folderId, userId);
		if (!targetFolder) {
			throw new BizError('目标文件夹不存在');
		}

		const priority = Number.isFinite(Number(params?.priority)) && params?.priority !== '' && params?.priority !== undefined
			? Number(params.priority)
			: existing.priority;

		return orm(c)
			.update(folderRule)
			.set({ ...clean, priority })
			.where(and(eq(folderRule.ruleId, ruleId), eq(folderRule.userId, userId)))
			.returning()
			.get();
	},

	async deleteRule(c, params, userId) {
		const ruleId = Number(params?.ruleId);
		if (!ruleId) {
			throw new BizError('缺少规则 ID');
		}
		await orm(c)
			.delete(folderRule)
			.where(and(eq(folderRule.ruleId, ruleId), eq(folderRule.userId, userId)))
			.run();
	},

	async reorderRules(c, params, userId) {
		const ruleIds = Array.isArray(params?.ruleIds)
			? params.ruleIds.map(id => Number(id)).filter(id => Number.isFinite(id) && id > 0)
			: [];

		if (ruleIds.length === 0) {
			return;
		}

		for (let i = 0; i < ruleIds.length; i++) {
			await orm(c)
				.update(folderRule)
				.set({ priority: (i + 1) * 10 })
				.where(and(eq(folderRule.ruleId, ruleIds[i]), eq(folderRule.userId, userId)))
				.run();
		}
	},

	/**
	 * 新信入库时按优先级自动匹配目标文件夹（First-Match-Wins）
	 */
	async resolveAutoFolderId(c, userId, mail) {
		if (!userId) return 0;
		try {
			const rules = await orm(c)
				.select({
					ruleId: folderRule.ruleId,
					folderId: folderRule.folderId,
					matchMode: folderRule.matchMode,
					matchFrom: folderRule.matchFrom,
					matchSubject: folderRule.matchSubject,
					matchSource: folderRule.matchSource,
					priority: folderRule.priority,
					enabled: folderRule.enabled
				})
				.from(folderRule)
				.innerJoin(
					folder,
					and(eq(folder.folderId, folderRule.folderId), eq(folder.isDel, isDel.NORMAL))
				)
				.where(and(eq(folderRule.userId, userId), eq(folderRule.enabled, 1)))
				.orderBy(asc(folderRule.priority), asc(folderRule.ruleId))
				.all();

			return findMatchingFolderId(rules, mail);
		} catch (e) {
			console.warn('自动归类规则匹配异常，已回退至收件箱:', e?.message || e);
			return 0;
		}
	},

	/**
	 * 对收件箱已有未归类邮件（folder_id = 0）立即执行一次自动归类规则
	 */
	async applyRulesToInbox(c, userId) {
		const rules = await orm(c)
			.select({
				ruleId: folderRule.ruleId,
				folderId: folderRule.folderId,
				matchMode: folderRule.matchMode,
				matchFrom: folderRule.matchFrom,
				matchSubject: folderRule.matchSubject,
				matchSource: folderRule.matchSource,
				priority: folderRule.priority,
				enabled: folderRule.enabled
			})
			.from(folderRule)
			.innerJoin(
				folder,
				and(eq(folder.folderId, folderRule.folderId), eq(folder.isDel, isDel.NORMAL))
			)
			.where(and(eq(folderRule.userId, userId), eq(folderRule.enabled, 1)))
			.orderBy(asc(folderRule.priority), asc(folderRule.ruleId))
			.all();

		if (rules.length === 0) {
			return { scanned: 0, moved: 0 };
		}

		// 单次最多扫描 1000 封未归类收件，防止单次 Worker 请求超时
		const inboxEmails = await orm(c)
			.select({
				emailId: email.emailId,
				sendEmail: email.sendEmail,
				name: email.name,
				senderEmail: email.senderEmail,
				subject: email.subject,
				source: email.source
			})
			.from(email)
			.where(
				and(
					eq(email.userId, userId),
					eq(email.type, emailConst.type.RECEIVE),
					eq(email.isDel, isDel.NORMAL),
					eq(email.folderId, 0)
				)
			)
			.limit(1000)
			.all();

		const buckets = new Map();
		let moved = 0;

		for (const item of inboxEmails) {
			const targetFolderId = findMatchingFolderId(rules, item);
			if (targetFolderId > 0) {
				if (!buckets.has(targetFolderId)) buckets.set(targetFolderId, []);
				buckets.get(targetFolderId).push(item.emailId);
				moved += 1;
			}
		}

		// 分批更新，每批 100 条避免 SQLite 参数上限
		for (const [targetFolderId, ids] of buckets.entries()) {
			for (let i = 0; i < ids.length; i += 100) {
				const chunk = ids.slice(i, i + 100);
				await orm(c)
					.update(email)
					.set({ folderId: targetFolderId })
					.where(and(eq(email.userId, userId), inArray(email.emailId, chunk)))
					.run();
			}
		}

		return { scanned: inboxEmails.length, moved };
	}
};

export default folderService;
