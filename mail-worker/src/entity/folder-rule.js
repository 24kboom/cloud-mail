import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const folderRule = sqliteTable('folder_rule', {
	ruleId: integer('rule_id').primaryKey({ autoIncrement: true }),
	userId: integer('user_id').notNull(),
	folderId: integer('folder_id').notNull(),
	name: text('name').default('').notNull(),
	matchMode: text('match_mode').default('all').notNull(),
	matchFrom: text('match_from').default('').notNull(),
	matchSubject: text('match_subject').default('').notNull(),
	matchSource: text('match_source').default('').notNull(),
	priority: integer('priority').default(100).notNull(),
	enabled: integer('enabled').default(1).notNull(),
	createTime: text('create_time').default(sql`CURRENT_TIMESTAMP`).notNull()
});

export default folderRule;
