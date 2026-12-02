import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import folderService from '../service/folder-service';

app.get('/folder/list', async (c) => {
	const data = await folderService.listFolders(c, userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.post('/folder/add', async (c) => {
	const data = await folderService.createFolder(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.put('/folder/update', async (c) => {
	const data = await folderService.updateFolder(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.delete('/folder/delete', async (c) => {
	await folderService.deleteFolder(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.get('/folder/rule/list', async (c) => {
	const data = await folderService.listRules(c, userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.post('/folder/rule/add', async (c) => {
	const data = await folderService.createRule(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.put('/folder/rule/update', async (c) => {
	const data = await folderService.updateRule(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.delete('/folder/rule/delete', async (c) => {
	await folderService.deleteRule(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.put('/folder/rule/reorder', async (c) => {
	await folderService.reorderRules(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.post('/folder/rule/apply', async (c) => {
	const data = await folderService.applyRulesToInbox(c, userContext.getUserId(c));
	return c.json(result.ok(data));
});
