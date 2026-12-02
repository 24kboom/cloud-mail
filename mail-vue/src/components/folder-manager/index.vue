<template>
  <el-dialog
      v-model="folderStore.managerVisible"
      :title="$t('folderManagerTitle')"
      width="680px"
      class="folder-manager-dialog"
      append-to-body
  >
    <el-tabs v-model="folderStore.managerTab">
      <!-- Tab 1: 自定义文件夹 -->
      <el-tab-pane :label="$t('folders')" name="folders">
        <div class="create-row">
          <el-input
              v-model="newFolderName"
              :placeholder="$t('folderNamePlaceholder')"
              maxlength="30"
              clearable
              @keyup.enter="handleCreateFolder"
          />
          <div class="color-picker-row">
            <button
                v-for="c in colorPalette"
                :key="c"
                type="button"
                class="color-dot"
                :class="{ active: newFolderColor === c }"
                :style="{ backgroundColor: c }"
                @click="newFolderColor = c"
            />
          </div>
          <el-button type="primary" :loading="savingFolder" @click="handleCreateFolder">
            {{ $t('add') }}
          </el-button>
        </div>

        <el-empty v-if="!folderStore.folders.length" :description="$t('noFoldersYet')" :image-size="64" />
        <div v-else class="folder-list">
          <div v-for="item in folderStore.folders" :key="item.folderId" class="folder-row">
            <template v-if="editingFolderId === item.folderId">
              <span class="dot" :style="{ backgroundColor: editFolderColor || '#409eff' }" />
              <el-input v-model="editFolderName" size="small" maxlength="30" style="flex: 1" />
              <el-button size="small" type="primary" @click="saveEditFolder(item.folderId)">{{ $t('save') }}</el-button>
              <el-button size="small" @click="editingFolderId = 0">{{ $t('cancel') }}</el-button>
            </template>
            <template v-else>
              <span class="dot" :style="{ backgroundColor: item.color || '#409eff' }" />
              <span class="folder-name">{{ item.name }}</span>
              <span class="folder-meta">{{ item.emailCount || 0 }}</span>
              <el-button size="small" text @click="startEditFolder(item)">{{ $t('rename') }}</el-button>
              <el-button size="small" text type="danger" @click="handleDeleteFolder(item)">{{ $t('delete') }}</el-button>
            </template>
          </div>
        </div>
      </el-tab-pane>

      <!-- Tab 2: 自动归类规则 -->
      <el-tab-pane :label="$t('autoClassifyRules')" name="rules">
        <div class="rule-toolbar">
          <span class="rule-tip">{{ $t('rulePriorityTip') }}</span>
          <el-button
              size="small"
              type="success"
              plain
              :loading="applyingRules"
              :disabled="!folderStore.rules.length"
              @click="handleApplyRules"
          >
            {{ $t('applyRulesToInbox') }}
          </el-button>
        </div>

        <div class="rule-form">
          <div class="rule-form-grid">
            <el-input v-model="ruleForm.name" size="small" :placeholder="$t('ruleNamePlaceholder')" />
            <el-select v-model="ruleForm.folderId" size="small" :placeholder="$t('selectTargetFolder')">
              <el-option
                  v-for="f in folderStore.folders"
                  :key="f.folderId"
                  :label="f.name"
                  :value="f.folderId"
              />
            </el-select>
            <el-select v-model="ruleForm.matchMode" size="small">
              <el-option value="all" :label="$t('matchAll')" />
              <el-option value="any" :label="$t('matchAny')" />
            </el-select>
            <el-select v-model="ruleForm.matchSource" size="small" clearable :placeholder="$t('sourceFilterAny')">
              <el-option value="" :label="$t('sourceFilterAny')" />
              <el-option value="direct" :label="$t('sourceDirect')" />
              <el-option value="gmail" :label="$t('sourceGmail')" />
              <el-option value="hotmail" :label="$t('sourceHotmail')" />
              <el-option value="icloud" :label="$t('sourceIcloud')" />
            </el-select>
          </div>
          <div class="rule-form-grid two-col">
            <el-input v-model="ruleForm.matchFrom" size="small" :placeholder="$t('matchFromPlaceholder')" clearable />
            <el-input v-model="ruleForm.matchSubject" size="small" :placeholder="$t('matchSubjectPlaceholder')" clearable />
          </div>
          <div class="rule-form-actions">
            <el-button size="small" type="primary" :loading="savingRule" @click="handleSaveRule">
              {{ editingRuleId ? $t('save') : $t('addRule') }}
            </el-button>
            <el-button v-if="editingRuleId" size="small" @click="resetRuleForm">{{ $t('cancel') }}</el-button>
          </div>
        </div>

        <el-empty v-if="!folderStore.rules.length" :description="$t('noRulesYet')" :image-size="60" />
        <div v-else class="rule-list">
          <div v-for="(rule, idx) in folderStore.rules" :key="rule.ruleId" class="rule-row">
            <span class="rule-order">#{{ idx + 1 }}</span>
            <div class="rule-info">
              <div class="rule-header">
                <span class="rule-title">{{ rule.name || $t('unnamedRule') }}</span>
                <span class="rule-arrow">→</span>
                <span class="rule-target">
                  <span class="dot small" :style="{ backgroundColor: rule.folderColor || '#409eff' }" />
                  {{ rule.folderName }}
                </span>
                <el-tag size="small" type="info">{{ rule.matchMode === 'any' ? $t('matchAnyShort') : $t('matchAllShort') }}</el-tag>
              </div>
              <div class="rule-conds">
                <span v-if="rule.matchFrom">{{ $t('from') }}: {{ rule.matchFrom }}</span>
                <span v-if="rule.matchSubject">{{ $t('subject') }}: {{ rule.matchSubject }}</span>
                <span v-if="rule.matchSource">{{ $t('sourceLabel') }}: {{ rule.matchSource }}</span>
              </div>
            </div>
            <div class="rule-ops">
              <el-switch
                  :model-value="rule.enabled === 1"
                  size="small"
                  @change="val => handleToggleRule(rule, val)"
              />
              <el-button size="small" text :disabled="idx === 0" @click="moveRule(idx, -1)">↑</el-button>
              <el-button size="small" text :disabled="idx === folderStore.rules.length - 1" @click="moveRule(idx, 1)">↓</el-button>
              <el-button size="small" text @click="startEditRule(rule)">{{ $t('edit') }}</el-button>
              <el-button size="small" text type="danger" @click="handleDeleteRule(rule.ruleId)">{{ $t('delete') }}</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useFolderStore } from '@/store/folder.js';
import { useEmailStore } from '@/store/email.js';
import {
  folderAdd,
  folderUpdate,
  folderDelete,
  folderRuleAdd,
  folderRuleUpdate,
  folderRuleDelete,
  folderRuleReorder,
  folderRuleApply,
} from '@/request/folder.js';

const { t } = useI18n();
const folderStore = useFolderStore();
const emailStore = useEmailStore();

const colorPalette = ['#409eff', '#d93025', '#008299', '#e6a23c', '#67c23a', '#8e44ad'];
const newFolderName = ref('');
const newFolderColor = ref('#409eff');
const savingFolder = ref(false);
const editingFolderId = ref(0);
const editFolderName = ref('');
const editFolderColor = ref('#409eff');

const savingRule = ref(false);
const applyingRules = ref(false);
const editingRuleId = ref(0);
const ruleForm = reactive({
  name: '',
  folderId: '',
  matchMode: 'all',
  matchFrom: '',
  matchSubject: '',
  matchSource: '',
});

function resetRuleForm() {
  editingRuleId.value = 0;
  ruleForm.name = '';
  ruleForm.folderId = folderStore.folders[0]?.folderId || '';
  ruleForm.matchMode = 'all';
  ruleForm.matchFrom = '';
  ruleForm.matchSubject = '';
  ruleForm.matchSource = '';
}

async function handleCreateFolder() {
  const name = newFolderName.value.trim();
  if (!name) return;
  try {
    savingFolder.value = true;
    await folderAdd({ name, color: newFolderColor.value });
    newFolderName.value = '';
    await folderStore.fetchFolders();
    ElMessage.success(t('setSuccess'));
  } finally {
    savingFolder.value = false;
  }
}

function startEditFolder(item) {
  editingFolderId.value = item.folderId;
  editFolderName.value = item.name;
  editFolderColor.value = item.color || '#409eff';
}

async function saveEditFolder(folderId) {
  const name = editFolderName.value.trim();
  if (!name) return;
  await folderUpdate({ folderId, name, color: editFolderColor.value });
  editingFolderId.value = 0;
  await Promise.all([folderStore.fetchFolders(), folderStore.fetchRules()]);
  ElMessage.success(t('setSuccess'));
}

async function handleDeleteFolder(item) {
  try {
    await ElMessageBox.confirm(
      t('deleteFolderConfirm', { name: item.name }),
      t('delete'),
      { type: 'warning' }
    );
    await folderDelete(item.folderId);
    await Promise.all([folderStore.fetchFolders(), folderStore.fetchRules()]);
    emailStore.emailScroll?.refreshList?.();
    ElMessage.success(t('setSuccess'));
  } catch {}
}

async function handleSaveRule() {
  if (!ruleForm.folderId) {
    ElMessage.warning(t('selectTargetFolder'));
    return;
  }
  try {
    savingRule.value = true;
    const payload = { ...ruleForm };
    if (editingRuleId.value) {
      await folderRuleUpdate({ ruleId: editingRuleId.value, ...payload });
    } else {
      await folderRuleAdd(payload);
    }
    resetRuleForm();
    await folderStore.fetchRules();
    ElMessage.success(t('setSuccess'));
  } finally {
    savingRule.value = false;
  }
}

function startEditRule(rule) {
  editingRuleId.value = rule.ruleId;
  ruleForm.name = rule.name || '';
  ruleForm.folderId = rule.folderId;
  ruleForm.matchMode = rule.matchMode || 'all';
  ruleForm.matchFrom = rule.matchFrom || '';
  ruleForm.matchSubject = rule.matchSubject || '';
  ruleForm.matchSource = rule.matchSource || '';
}

async function handleToggleRule(rule, enabled) {
  await folderRuleUpdate({ ruleId: rule.ruleId, enabled: enabled ? 1 : 0 });
  await folderStore.fetchRules();
}

async function handleDeleteRule(ruleId) {
  await folderRuleDelete(ruleId);
  await folderStore.fetchRules();
}

async function moveRule(idx, delta) {
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= folderStore.rules.length) return;
  const arr = [...folderStore.rules];
  const [moved] = arr.splice(idx, 1);
  arr.splice(targetIdx, 0, moved);
  await folderRuleReorder(arr.map(r => r.ruleId));
  await folderStore.fetchRules();
}

async function handleApplyRules() {
  try {
    applyingRules.value = true;
    const res = await folderRuleApply();
    await folderStore.fetchFolders();
    emailStore.emailScroll?.refreshList?.();
    ElMessage.success(t('applyRulesResult', { scanned: res?.scanned || 0, moved: res?.moved || 0 }));
  } finally {
    applyingRules.value = false;
  }
}
</script>

<style scoped lang="scss">
.create-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.color-picker-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.color-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}

.color-dot.active {
  border-color: var(--el-text-color-primary);
  transform: scale(1.1);
}

.folder-list, .rule-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
}

.folder-row, .rule-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot.small {
  width: 8px;
  height: 8px;
  display: inline-block;
  margin-right: 4px;
}

.folder-name {
  flex: 1;
  font-weight: 500;
}

.folder-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.rule-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.rule-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.rule-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  margin-bottom: 12px;
}

.rule-form-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.rule-form-grid.two-col {
  grid-template-columns: repeat(2, 1fr);
}

.rule-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.rule-order {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 24px;
}

.rule-info {
  flex: 1;
  min-width: 0;
}

.rule-header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rule-title {
  font-weight: 500;
}

.rule-arrow {
  color: var(--el-text-color-secondary);
}

.rule-target {
  display: inline-flex;
  align-items: center;
  font-size: 13px;
}

.rule-conds {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 4px;
}

.rule-ops {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
</style>
