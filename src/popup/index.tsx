import { GithubFilled, PlusOutlined, QuestionCircleOutlined, DeleteOutlined, EditOutlined } from "@ant-design/icons";
import {
  Button,
  ConfigProvider,
  Divider,
  Form,
  Input,
  Layout,
  message,
  Select,
  Switch,
  Tooltip,
  Typography,
  Modal,
  theme,
  Alert,
} from "antd";
import { useEffect, useState } from "react";
import {
  APPEARANCE_OPTIONS,
  COMMON_CONFLICT_HOTKEYS,
  SEARCH_ENGINE_OPTIONS,
  SORT_OPTIONS,
} from "~const";
import { useTheme } from "~hooks/useTheme";
import type { SearchEngineConfig, UserOptions } from "~store/options";
import {
  DEFAULT_OPTIONS,
  setUserOptions,
  useAllSearchEngines,
  useUserOptions,
} from "~store/options";
import { detectHotkeyConflict } from "~utils/hotkeyUtils";
import { t } from "~utils/i18n";
import { version } from "../../package.json";
import HotkeyInput from "./components/hotkeyInput";
import "./index.css";

const algorithmMap = {
  light: theme.defaultAlgorithm,
  dark: theme.darkAlgorithm,
};

const { Title } = Typography;

function validateHotkey(val: string) {
  if (!val) {
    return Promise.reject(new Error(t("hotkeyErrorNoKey")));
  }

  const keys = val.split("+");
  const modifierKeys = ["ctrl", "cmd", "alt", "shift", "meta"];
  const hasModifier = keys.some((key) => modifierKeys.includes(key));
  const hasNormalKey = keys.some((key) => !modifierKeys.includes(key));

  if (!hasModifier) {
    return Promise.reject(new Error(t("hotkeyErrorNoModifier")));
  }

  if (!hasNormalKey) {
    return Promise.reject(new Error(t("hotkeyErrorNoNormalKey")));
  }

  return Promise.resolve();
}

function IndexPopup() {
  const [form] = Form.useForm();
  const [theme] = useTheme();
  const userOptions = useUserOptions();
  const allEngines = useAllSearchEngines();

  const [customEngineModalVisible, setCustomEngineModalVisible] = useState(false);
  const [editingEngine, setEditingEngine] = useState<SearchEngineConfig | null>(null);
  const [engineForm] = Form.useForm();
  const [hotkeyConflict, setHotkeyConflict] = useState<string | null>(null);

  useEffect(() => {
    if (userOptions && form) {
      form.setFieldsValue(userOptions);
    }
  }, [userOptions, form]);

  const handleFormChange = (
    changedValues: Partial<UserOptions>,
    allValues: UserOptions,
  ) => {
    if (changedValues.hotkey) {
      const conflict = detectHotkeyConflict(changedValues.hotkey);
      if (conflict) {
        setHotkeyConflict(conflict.description);
      } else {
        setHotkeyConflict(null);
      }

      validateHotkey(changedValues.hotkey)
        .then(() => {
          setUserOptions(allValues);
        })
        .catch((err) => {
          message.error(err.message);
        });
    } else {
      setUserOptions(allValues);
    }
  };

  const handleAddEngine = () => {
    setEditingEngine(null);
    engineForm.resetFields();
    setCustomEngineModalVisible(true);
  };

  const handleEditEngine = (engine: SearchEngineConfig) => {
    setEditingEngine(engine);
    engineForm.setFieldsValue({
      name: engine.name,
      label: engine.label,
      prefix: engine.prefix || "",
      searchUrl: engine.searchUrl,
    });
    setCustomEngineModalVisible(true);
  };

  const handleDeleteEngine = (engine: SearchEngineConfig) => {
    if (engine.isBuiltIn) {
      message.error("内置搜索引擎不能删除");
      return;
    }

    const newCustomEngines = userOptions.customSearchEngines.filter(
      (e) => e.id !== engine.id
    );

    setUserOptions({
      ...userOptions,
      customSearchEngines: newCustomEngines,
    });

    message.success(t("success"));
  };

  const handleSaveEngine = () => {
    engineForm.validateFields().then((values) => {
      const { name, label, prefix, searchUrl } = values;

      if (!searchUrl.includes("{query}")) {
        message.error(t("bangValidateUrlNoPlaceholder"));
        return;
      }

      if (prefix) {
        const existingEngine = allEngines.find(
          (e) =>
            e.prefix?.toLowerCase() === prefix.toLowerCase() &&
            e.id !== editingEngine?.id
        );
        if (existingEngine) {
          message.error("该前缀已被使用");
          return;
        }
      }

      let newCustomEngines = [...userOptions.customSearchEngines];

      if (editingEngine) {
        newCustomEngines = newCustomEngines.map((e) =>
          e.id === editingEngine.id
            ? { ...e, name, label, prefix: prefix || undefined, searchUrl }
            : e
        );
      } else {
        const newEngine: SearchEngineConfig = {
          id: `custom-${Date.now()}`,
          name,
          label,
          prefix: prefix || undefined,
          searchUrl,
          isBuiltIn: false,
        };
        newCustomEngines.push(newEngine);
      }

      setUserOptions({
        ...userOptions,
        customSearchEngines: newCustomEngines,
      });

      setCustomEngineModalVisible(false);
      setEditingEngine(null);
      message.success(t("success"));
    });
  };

  const getEngineOptions = () => {
    const builtInOptions = SEARCH_ENGINE_OPTIONS;
    const customOptions = userOptions.customSearchEngines.map((e) => ({
      label: e.label,
      value: e.id,
    }));
    return [...builtInOptions, ...customOptions];
  };

  return (
    <ConfigProvider theme={{ algorithm: algorithmMap[theme] }}>
      <Layout className="w-[300px] min-h-[450px] max-h-[600px] p-4 overflow-y-auto">
        <div className="flex justify-between items-center">
          <Title level={5}>{t("settings")}</Title>
          <div className="text-sm text-gray-500">v{version}</div>
        </div>
        <Divider size="small" />
        <Form
          form={form}
          layout="inline"
          size="small"
          labelCol={{ span: 10 }}
          wrapperCol={{ span: 14 }}
          onValuesChange={handleFormChange}
        >
          <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            {t("basicConfig")}
          </div>
          <Form.Item
            label={t("searchEngine")}
            name="searchEngine"
            className="w-full"
          >
            <Select
              options={getEngineOptions()}
              placeholder={t("selectSearchEngine")}
            />
          </Form.Item>
          <Form.Item
            label={t("appearance")}
            name="appearance"
            className="w-full"
          >
            <Select
              options={APPEARANCE_OPTIONS}
              placeholder={t("selectAppearance")}
            />
          </Form.Item>
          <Form.Item
            label={t("hotkey")}
            name="hotkey"
            className="w-full"
            rules={[
              {
                validator: (_, val: string) => validateHotkey(val),
              },
            ]}
          >
            <HotkeyInput placeholder={t("clickToRecordHotkey")} />
          </Form.Item>
          {hotkeyConflict && (
            <Alert
              message={t("hotkeyConflictWarning")}
              description={t("hotkeyConflictMessage", { conflict: hotkeyConflict })}
              type="warning"
              showIcon
              className="w-full mb-3"
              size="small"
            />
          )}

          <Divider size="small" />

          <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            {t("sortOrder")}
          </div>
          <Form.Item
            label={t("sortOrder")}
            name="sortType"
            className="w-full"
          >
            <Select
              options={SORT_OPTIONS}
              placeholder={t("sortByRelevance")}
            />
          </Form.Item>

          <Divider size="small" />

          <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            {t("advancedConfig")}
          </div>
          <Form.Item
            label={t("enableTabGrouping")}
            name="enableTabGrouping"
            className="w-full"
            valuePropName="checked"
          >
            <Switch size="small" />
          </Form.Item>
          <Form.Item
            label={t("enableBatchClose")}
            name="enableBatchClose"
            className="w-full"
            valuePropName="checked"
          >
            <Switch size="small" />
          </Form.Item>

          <Divider size="small" />

          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {t("customSearchEngines")}
            </div>
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={handleAddEngine}
            >
              {t("addSearchEngine")}
            </Button>
          </div>

          {userOptions.customSearchEngines.length === 0 ? (
            <div className="text-sm text-gray-400 text-center py-4">
              暂无自定义搜索引擎
            </div>
          ) : (
            <div className="space-y-2 mb-4">
              {userOptions.customSearchEngines.map((engine) => (
                <div
                  key={engine.id}
                  className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded-lg"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">
                      {engine.label}
                      {engine.prefix && (
                        <span className="ml-2 text-xs text-blue-500">
                          ({engine.prefix})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400 truncate">
                      {engine.searchUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 ml-2 flex-shrink-0">
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => handleEditEngine(engine)}
                    />
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => handleDeleteEngine(engine)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <Divider size="small" />

          <div className="flex items-center gap-2 mb-3">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {t("bangMode")}
            </div>
            <Tooltip
              title={
                <div>
                  <div className="mb-2">{t("bangModeTooltipLine1")}</div>
                  <div>{t("bangModeTooltipLine2")}</div>
                </div>
              }
            >
              <QuestionCircleOutlined className="text-gray-400" />
            </Tooltip>
          </div>
          {Object.keys(userOptions?.bangConfig || {}).map((bangName) => (
            <Form.Item
              key={bangName}
              label={bangName}
              name={["bangConfig", bangName]}
              className="w-full"
            >
              <Input placeholder={t("bangKeywordPlaceholder")} />
            </Form.Item>
          ))}
        </Form>

        <Divider size="small" />

        <div className="mt-2">
          <div className="text-center text-xs text-gray-500">
            <span>{t("feedbackDescription")}</span>
            <Button
              icon={<GithubFilled />}
              size="small"
              type="link"
              href="https://github.com/MoYuM/moyu-search/issues/new"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs"
            >
              {t("feedback")}
            </Button>
          </div>
        </div>
      </Layout>

      <Modal
        title={
          editingEngine
            ? t("editSearchEngine")
            : t("addSearchEngine")
        }
        open={customEngineModalVisible}
        onOk={handleSaveEngine}
        onCancel={() => {
          setCustomEngineModalVisible(false);
          setEditingEngine(null);
        }}
        okText={t("confirm")}
        cancelText={t("cancel")}
      >
        <Form
          form={engineForm}
          layout="vertical"
          className="mt-4"
        >
          <Form.Item
            label={t("searchEngineName")}
            name="name"
            rules={[{ required: true, message: "请输入名称" }]}
          >
            <Input placeholder="例如: DuckDuckGo" />
          </Form.Item>
          <Form.Item
            label={t("searchEngineLabel")}
            name="label"
            rules={[{ required: true, message: "请输入显示名称" }]}
          >
            <Input placeholder="例如: DuckDuckGo" />
          </Form.Item>
          <Form.Item
            label={t("searchEnginePrefix")}
            name="prefix"
            extra="用于快速切换搜索引擎，例如输入 'ddg:关键词' 即可使用该引擎搜索"
          >
            <Input placeholder="例如: ddg" />
          </Form.Item>
          <Form.Item
            label={t("searchEngineUrl")}
            name="searchUrl"
            rules={[
              { required: true, message: "请输入搜索 URL" },
            ]}
            extra={t("searchEngineUrlHint")}
          >
            <Input placeholder="https://duckduckgo.com/?q={query}" />
          </Form.Item>
        </Form>
      </Modal>
    </ConfigProvider>
  );
}

export default IndexPopup;
