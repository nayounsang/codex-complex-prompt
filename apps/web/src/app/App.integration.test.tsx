import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StrictMode } from 'react';
import { crepeTestState } from '../shared/testing/mock-crepe.js';

vi.mock('../features/input/DrawingDialog.js', async () => {
  const React = await import('react');
  return {
    DrawingDialog: (props: {
      readonly attachmentId?: string;
      readonly initialScene?: string;
      readonly onSave: (input: { id?: string; png: string; scene: string }) => Promise<void>;
      readonly onClose: () => void;
    }) =>
      React.createElement(
        React.Fragment,
        null,
        React.createElement('output', { 'data-testid': 'drawing-scene' }, props.initialScene ?? ''),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => {
              void props
                .onSave({
                  ...(props.attachmentId === undefined ? {} : { id: props.attachmentId }),
                  png: 'data:image/png;base64,updated',
                  scene: '{"elements":[]}',
                })
                .then(props.onClose);
            },
          },
          'Save mocked drawing',
        ),
      ),
  };
});

import { App } from './App.js';
import { hasRenderedSourceMap } from '../shared/markdown/markdown-source-map.js';
import { restoreSelectionAnchor } from '../shared/markdown/selection-anchor.js';

class MockWebSocket {
  public static readonly OPEN = 1;
  public static readonly CLOSED = 3;
  public static instance: MockWebSocket | undefined;
  public static instances: MockWebSocket[] = [];
  public readonly readyState = MockWebSocket.OPEN;
  public readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>();
  public readonly url: string;
  public readonly send = vi.fn();
  public readonly close = vi.fn();

  public constructor(url: string) {
    this.url = url;
    MockWebSocket.instance = this;
    MockWebSocket.instances.push(this);
  }

  public addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    if (type === 'open') listener(new MessageEvent('open'));
  }

  public removeEventListener(type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter(
        (registeredListener) => registeredListener !== listener,
      ),
    );
  }

  public emit(type: string, data: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(new MessageEvent(type, { data }));
    }
  }
}

afterEach(() => {
  cleanup();
  MockWebSocket.instance = undefined;
  MockWebSocket.instances = [];
  crepeTestState.state.instance = undefined;
  crepeTestState.state.createError = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

function installMediaMimeHeadResponse(): void {
  const originalFetch = globalThis.fetch;
  const mimeTypes: Readonly<Record<string, string>> = {
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    png: 'image/png',
    svg: 'image/svg+xml',
    webm: 'video/webm',
    webp: 'image/webp',
  };
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (init?.method?.toUpperCase() === 'HEAD') {
      const requestUrl =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const { pathname } = new URL(requestUrl, window.location.href);
      if (!(pathname.includes('/_complex-prompt/attachments/') && pathname.endsWith('.json'))) {
        const extension = pathname.split('.').pop()?.toLowerCase() ?? '';
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({
            'Content-Type': mimeTypes[extension] ?? 'application/octet-stream',
          }),
        } as Response);
      }
    }
    return init === undefined ? originalFetch(input) : originalFetch(input, init);
  });
}

function renderWithSession(
  bridge = 'http://127.0.0.1:4321',
  initialMarkdown?: string,
  feedbackLoop = false,
  attachment?: { readonly url: string; readonly token: string },
): MockWebSocket {
  const params = new URLSearchParams({ token: 'test-token', bridge });
  window.history.replaceState({}, '', `/?${params.toString()}`);
  installMediaMimeHeadResponse();
  vi.stubGlobal('WebSocket', MockWebSocket);
  vi.stubGlobal('crypto', { randomUUID: () => '00000000-0000-4000-8000-000000000004' });

  render(<App />);
  const socket = MockWebSocket.instance;
  if (socket === undefined) throw new Error('Mock WebSocket was not created.');
  act(() => {
    socket.emit(
      'message',
      JSON.stringify({
        type: 'session.ready',
        sessionId: '00000000-0000-4000-8000-000000000005',
        expiresAt: '2026-09-20T00:00:00.000Z',
        ...(initialMarkdown === undefined ? {} : { initialMarkdown }),
        ...(feedbackLoop ? { feedbackLoop } : {}),
        ...(attachment === undefined
          ? {}
          : { attachmentUrl: attachment.url, attachmentToken: attachment.token }),
      }),
    );
  });
  const editorPlaceholder = screen.queryByRole('button', { name: 'Markdown command editor' });
  if (editorPlaceholder !== null) fireEvent.pointerEnter(editorPlaceholder);
  return socket;
}

function provideTemplateList(
  socket: MockWebSocket,
  templates: readonly { id: string; name: string; description: string; body: string }[],
  initialMarkdown = '',
  templatesError?: string,
): void {
  act(() => {
    socket.emit(
      'message',
      JSON.stringify({
        type: 'session.ready',
        sessionId: '00000000-0000-4000-8000-000000000005',
        expiresAt: '2026-09-20T00:00:00.000Z',
        initialMarkdown,
        templates,
        ...(templatesError === undefined ? {} : { templatesError }),
      }),
    );
  });
}

function selectSourceRange(root: HTMLElement, start: number, end: number): void {
  setSourceRange(root, start, end);
  fireEvent.mouseDown(root);
  fireEvent.mouseUp(root);
}

function setSourceRange(root: HTMLElement, start: number, end: number): void {
  const quote = root.textContent?.slice(start, end) ?? '';
  if (!restoreSelectionAnchor(root, { quote, start, end, rect: new DOMRect() })) {
    throw new Error('Source range was not rendered.');
  }
}

function selectCodeSourceRange(root: HTMLElement, start: number, end: number): void {
  const codeBlock = root.querySelector<HTMLElement>('.milkdown-code-block');
  const codeContent = codeBlock?.querySelector<HTMLElement>('.cm-content');
  const textNode = codeContent?.firstChild;
  const sourceStart = Number(codeBlock?.dataset['codeSourceStart']);
  if (!(textNode instanceof Text) || !Number.isFinite(sourceStart)) {
    throw new Error('Code source range was not rendered.');
  }
  const range = document.createRange();
  range.setStart(textNode, start - sourceStart);
  range.setEnd(textNode, end - sourceStart);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  fireEvent.mouseDown(root);
  fireEvent.mouseUp(root);
}

async function editMarkdown(markdown: string): Promise<void> {
  const editor = await screen.findByRole('textbox', { name: 'Command' });
  editor.textContent = markdown;
  fireEvent.input(editor);
}

describe('App integration', () => {
  it('새 템플릿을 저장하면 브리지 응답의 목록에 나타난다', async () => {
    const socket = renderWithSession();
    provideTemplateList(socket, []);
    fireEvent.click(screen.getByRole('combobox', { name: 'Project template' }));
    fireEvent.click(await screen.findByRole('option', { name: /Create your first template/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: '새 템플릿' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), {
      target: { value: '설명' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Markdown body' }), {
      target: { value: '# 본문' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    const saveRequest = JSON.parse(String(socket.send.mock.calls.at(-1)?.[0])) as {
      requestId: string;
      template: { id: string; name: string; description: string; body: string };
    };
    expect(saveRequest).toMatchObject({
      type: 'template.save',
      template: { name: '새 템플릿', description: '설명', body: '# 본문' },
    });
    act(() =>
      socket.emit(
        'message',
        JSON.stringify({
          type: 'template.result',
          requestId: saveRequest.requestId,
          status: 'accepted',
          templates: [saveRequest.template],
        }),
      ),
    );

    expect(await screen.findByRole('combobox', { name: 'Project template' })).toHaveTextContent(
      '새 템플릿',
    );
  });

  it('템플릿 항목에서 삭제를 선택하고 확인하면 삭제 요청을 보낸다', async () => {
    const socket = renderWithSession();
    const template = {
      id: '00000000-0000-4000-8000-000000000033',
      name: '삭제할 템플릿',
      description: '설명',
      body: '본문',
    };
    provideTemplateList(socket, [template]);
    fireEvent.click(screen.getByRole('combobox', { name: 'Project template' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete 삭제할 템플릿' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('삭제할 템플릿');

    fireEvent.click(screen.getByRole('button', { name: 'Delete template' }));

    const deleteRequest = JSON.parse(String(socket.send.mock.calls.at(-1)?.[0])) as {
      requestId: string;
      id: string;
    };
    expect(deleteRequest).toMatchObject({ type: 'template.delete', id: template.id });
    act(() =>
      socket.emit(
        'message',
        JSON.stringify({
          type: 'template.result',
          requestId: deleteRequest.requestId,
          status: 'accepted',
          templates: [],
        }),
      ),
    );

    expect(await screen.findByText('No project templates yet.')).toBeInTheDocument();
  });

  it('세션 토큰이 없으면 오류를 표시하고 전송을 막는다', () => {
    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('needs a bridge session token');
    expect(screen.getByRole('button', { name: 'Send to agent' })).toBeDisabled();
  });

  it('잘못된 브리지 URL이면 화면을 유지하고 오류 상태를 표시한다', async () => {
    window.history.replaceState({}, '', '/?token=test-token&bridge=%25');

    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('bridge URL is invalid'),
    );
    expect(screen.getByRole('button', { name: 'Send to agent' })).toBeDisabled();
  });

  it('에디터 영역에 포인터가 들어오면 지연된 Markdown 편집기를 표시한다', async () => {
    render(<App />);

    const editorPlaceholder = screen.getByRole('button', { name: 'Markdown command editor' });
    fireEvent.pointerEnter(editorPlaceholder);

    expect(await screen.findByRole('textbox', { name: 'Command' })).toBeInTheDocument();
  });

  it('브리지 오리진에 맞는 WebSocket을 연결한다', () => {
    const socket = renderWithSession('https://127.0.0.1:4321');

    expect(socket.url).toBe('wss://127.0.0.1:4321/ws');
  });

  it('원격 브리지 URL이면 WebSocket 연결을 만들지 않는다', async () => {
    window.history.replaceState({}, '', '/?token=test-token&bridge=https%3A%2F%2Fbridge.example');
    vi.stubGlobal('WebSocket', MockWebSocket);

    render(<App />);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('loopback host'));
    expect(MockWebSocket.instances).toHaveLength(0);
  });

  it('Strict Mode에서 폐기된 연결이 활성 연결 상태를 덮어쓰지 않는다', async () => {
    window.history.replaceState({}, '', '/?token=test-token&bridge=http%3A%2F%2F127.0.0.1%3A4321');
    vi.stubGlobal('WebSocket', MockWebSocket);

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(2));
    const [discardedConnection, activeConnection] = MockWebSocket.instances;
    if (discardedConnection === undefined || activeConnection === undefined) {
      throw new Error('Strict Mode did not create both WebSocket connections.');
    }

    expect(activeConnection.url).toBe('ws://127.0.0.1:4321/ws');
    activeConnection.emit(
      'message',
      JSON.stringify({
        type: 'session.ready',
        sessionId: '00000000-0000-4000-8000-000000000005',
        expiresAt: '2026-09-20T00:00:00.000Z',
      }),
    );
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Connected'));

    discardedConnection.emit('close', undefined);

    expect(screen.getByRole('status')).toHaveTextContent('Connected');
  });

  it('연결되면 Markdown 편집기와 비활성 전송 버튼을 표시한다', async () => {
    renderWithSession();

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Connected');
      expect(screen.getByRole('textbox', { name: 'Command' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send to agent' })).toBeDisabled();
    });
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prompt actions' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prompt editor' })).toBeInTheDocument();
    expect(screen.queryByText('New prompt')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /textarea/i })).not.toBeInTheDocument();
  });

  it('AI Feedback Mode에서 피드백이 없으면 Send Feedback을 비활성화한다', () => {
    renderWithSession();

    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    expect(screen.getByRole('button', { name: 'Send Feedback' })).toBeDisabled();
  });

  it('인증된 세션 준비 메시지의 Markdown을 편집기 초기값으로 전송한다', async () => {
    const socket = renderWithSession('http://127.0.0.1:4321', '한글\n\n특수문자: &?#');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send to agent' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: '한글\n\n특수문자: &?#',
      }),
    );
    expect(window.location.search).toBe('');
  });

  it('Markdown 이미지 URL을 포함한 문서를 앞뒤 공백 없이 전송한다', async () => {
    const socket = renderWithSession();
    const markdown = '  # Fix the tests\n\n![diagram](https://example.com/diagram.png)  ';

    await editMarkdown(markdown);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send to agent' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: '# Fix the tests\n\n![diagram](https://example.com/diagram.png)',
      }),
    );
  });

  it('문서를 보내는 동안 편집기와 전송 버튼을 잠근다', async () => {
    const socket = renderWithSession();

    await editMarkdown('Run the tests');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send to agent' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: 'Run the tests',
      }),
    );
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    expect(screen.getByTestId('markdown-editor')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveAttribute(
      'contenteditable',
      'false',
    );
  });

  it('빈 문서에서는 전송 버튼을 비활성화한다', async () => {
    renderWithSession();

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Command' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Send to agent' })).toBeDisabled();
  });

  it('12,000자를 초과한 Markdown은 제출 시 오류를 표시한다', async () => {
    renderWithSession();

    await editMarkdown('a'.repeat(12_001));

    const sendButton = await screen.findByRole('button', { name: 'Send to agent' });
    expect(sendButton).toBeEnabled();

    fireEvent.click(sendButton);

    expect(screen.getByRole('alert')).toHaveTextContent('12,000 characters or fewer');
  });

  it('명령 접수 후 3초 뒤 닫힌다는 안내를 표시하고 창을 닫는다', async () => {
    const socket = renderWithSession();
    await screen.findByRole('textbox', { name: 'Command' });
    vi.useFakeTimers();
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => undefined);

    const editor = screen.getByRole('textbox', { name: 'Command' });
    editor.textContent = 'Run the tests';
    fireEvent.input(editor);
    expect(screen.getByRole('button', { name: 'Send to agent' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(closeSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => {
      socket.emit(
        'message',
        JSON.stringify({
          type: 'prompt.result',
          submissionId: '00000000-0000-4000-8000-000000000004',
          status: 'accepted',
        }),
      );
    });

    expect(screen.getByRole('dialog')).toHaveTextContent('This window will close in 3 seconds.');
    await act(async () => vi.advanceTimersByTime(999));
    expect(closeSpy).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(screen.getByRole('dialog')).toHaveTextContent('This window will close in 3 seconds.');
    await act(async () => vi.advanceTimersByTime(2_000));
    expect(closeSpy).toHaveBeenCalledOnce();
  });

  it('명령 접수 결과가 성공이면 성공 상태를 표시한다', async () => {
    const socket = renderWithSession();
    socket.emit(
      'message',
      JSON.stringify({
        type: 'prompt.result',
        submissionId: '00000000-0000-4000-8000-000000000004',
        status: 'accepted',
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Sent'),
    );
  });

  it('서버가 명령을 거부하면 오류를 표시한다', async () => {
    const socket = renderWithSession();
    socket.emit(
      'message',
      JSON.stringify({
        type: 'prompt.result',
        submissionId: '00000000-0000-4000-8000-000000000004',
        status: 'failed',
        error: 'Command rejected',
      }),
    );

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Command rejected'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('잘못된 JSON 메시지를 받으면 프로토콜 오류를 표시한다', async () => {
    const socket = renderWithSession();
    socket.emit('message', '{not-json');

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('returned an invalid message'),
    );
  });

  it('WebSocket 오류가 발생하면 연결 종료 후에도 오류 상태를 유지한다', async () => {
    const socket = renderWithSession();
    socket.emit('error', undefined);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Could not connect'));

    socket.emit('close', undefined);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Could not connect'));
  });

  it('제출 중 브리지 연결이 종료되면 전송 상태를 해제한다', async () => {
    const socket = renderWithSession();
    await editMarkdown('Submit while connected');
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    socket.emit('close', undefined);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Disconnected'));
    expect(screen.queryByRole('button', { name: 'Sending…' })).not.toBeInTheDocument();
  });

  it('Crepe 초기화가 실패하면 편집기 오류와 재시도 안내를 표시한다', async () => {
    crepeTestState.state.createError = new Error('Crepe initialization failed.');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithSession();

    expect(
      await screen.findByText('Editor failed to load. Reload to try again.'),
    ).toBeInTheDocument();
  });

  it('AI Feedback Mode로 전환하면 Markdown을 읽기 전용으로 표시한다', async () => {
    renderWithSession();
    await editMarkdown('# Review this');
    expect(screen.getByTestId('markdown-editor')).toHaveClass('markdown-content');

    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    expect(screen.getByRole('tab', { name: 'AI Feedback Mode' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Review this' })).toBeInTheDocument(),
    );
    expect(screen.getByTestId('annotated-markdown')).not.toHaveTextContent('# Review this');
    expect(screen.getByTestId('annotated-markdown')).toHaveClass('markdown-content');
    expect(
      screen
        .getByRole('button', { name: 'Add global feedback' })
        .querySelector('.global-feedback-icon'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByTestId('feedback-markdown-editor').querySelector('.ProseMirror'),
      ).toHaveAttribute('aria-label', 'Markdown feedback document'),
    );
    expect(screen.queryByRole('textbox', { name: 'Command' })).not.toBeInTheDocument();
  });

  it('Feedback Mode에서 여러 table cell을 선택하면 표 전체 feedback composer를 표시한다', async () => {
    renderWithSession();
    const markdown = '| Name | Value |\n| --- | --- |\n| mode | feedback |';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    const table = await waitFor(() => {
      const renderedTable = article.querySelector('.milkdown-table-block');
      expect(renderedTable).not.toBeNull();
      return renderedTable as HTMLElement;
    });
    table.querySelectorAll('td').forEach((cell) => cell.classList.add('selectedCell'));
    fireEvent.mouseDown(article);
    fireEvent.mouseUp(article);

    const composer = await screen.findByRole('textbox', { name: 'Feedback on selection' });

    expect(composer.closest('form')?.querySelector('q')?.textContent).toBe(markdown);
  });

  it('표 CellSelection feedback을 닫은 뒤 문단을 선택하면 문단 feedback composer를 표시한다', async () => {
    renderWithSession();
    const markdown = 'Outside text\n\n| Name | Value |\n| --- | --- |\n| mode | feedback |';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    const table = await waitFor(() => {
      const renderedTable = article.querySelector('.milkdown-table-block');
      expect(renderedTable).not.toBeNull();
      return renderedTable as HTMLElement;
    });
    table.querySelectorAll('td').forEach((cell) => cell.classList.add('selectedCell'));
    fireEvent.mouseDown(article);
    fireEvent.mouseUp(article);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(table.querySelector('.selectedCell')).toBeNull();
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));

    const outsideTextStart = markdown.indexOf('Outside text');
    selectSourceRange(article, outsideTextStart, outsideTextStart + 'Outside text'.length);

    const composer = await screen.findByRole('textbox', { name: 'Feedback on selection' });
    expect(composer.closest('form')?.querySelector('q')?.textContent).toBe('Outside text');
  });

  it('global feedback을 추가하면 feedback 목록과 전송 버튼의 개수를 갱신한다', async () => {
    renderWithSession();
    await editMarkdown('# Review this');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));

    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Make the title more specific.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    expect(screen.getByRole('region', { name: 'Prompt actions' })).toHaveTextContent(
      'Send Feedback (1)',
    );
    expect(screen.getByRole('complementary', { name: 'Feedback list' })).toHaveTextContent(
      'Make the title more specific.',
    );
    expect(screen.getByRole('button', { name: 'Edit global feedback' })).toHaveTextContent('Added');
  });

  it('기존 global feedback을 다시 열면 새 항목 대신 기존 내용을 수정한다', async () => {
    renderWithSession();
    await editMarkdown('# Review this');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Make the title more specific.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    fireEvent.click(screen.getByRole('button', { name: 'Edit global feedback' }));

    const composer = screen.getByRole('textbox', { name: 'Global feedback' });
    expect(composer).toHaveValue('Make the title more specific.');
    fireEvent.change(composer, { target: { value: 'Use a concise title.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    expect(screen.getByRole('complementary', { name: 'Feedback list' })).toHaveTextContent(
      'Use a concise title.',
    );
    expect(screen.getByRole('complementary', { name: 'Feedback list' })).not.toHaveTextContent(
      'Make the title more specific.',
    );
    expect(screen.getByRole('region', { name: 'Prompt actions' })).toHaveTextContent(
      'Send Feedback (1)',
    );
  });

  it('Feedback Mode에서 텍스트를 드래그하면 선택 영역 위에 feedback tooltip을 표시한다', async () => {
    renderWithSession();
    await editMarkdown('# Review this\n\nSecond paragraph');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(article.querySelector('h1')?.textContent).toBe('Review this'));
    const textNode = article.querySelector('h1')?.firstChild;
    if (!(textNode instanceof Text)) throw new Error('Rendered heading text was not found.');
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.mouseDown(article);
    fireEvent.mouseUp(article);

    expect(
      await screen.findByRole('textbox', { name: 'Feedback on selection' }),
    ).toBeInTheDocument();
    expect(
      within(article).queryByRole('textbox', { name: 'Feedback on selection' }),
    ).not.toBeInTheDocument();
    expect(within(article).getByText('Review this')).toBeInTheDocument();
  });

  it('키보드로 문서를 선택하면 선택 영역 위에 feedback tooltip을 표시한다', async () => {
    renderWithSession();
    await editMarkdown('Keyboard selection');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(article.querySelector('p')?.textContent).toBe('Keyboard selection'));
    const textNode = article.querySelector('p')?.firstChild;
    if (!(textNode instanceof Text)) throw new Error('Rendered paragraph text was not found.');
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));

    expect(
      await screen.findByRole('textbox', { name: 'Feedback on selection' }),
    ).toBeInTheDocument();
  });

  it('겹치는 선택 영역은 기존 feedback을 열고 확장된 범위로 저장한다', async () => {
    renderWithSession();
    await editMarkdown('Plain text for selection');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    selectSourceRange(article, 0, 5);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Keep this context.' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Add feedback' }));
    expect(article.querySelector('.markdown-source-span')).toBeNull();

    selectSourceRange(screen.getByTestId('annotated-markdown'), 3, 8);
    const composer = await screen.findByRole('textbox', { name: 'Feedback on selection' });
    expect(composer).toHaveValue('Keep this context.');
    expect(screen.getByRole('button', { name: 'Send Feedback (1)' })).toBeInTheDocument();

    fireEvent.change(composer, { target: { value: 'Use the expanded context.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    expect(screen.getByRole('complementary', { name: 'Feedback list' })).toHaveTextContent(
      'Use the expanded context.',
    );
    expect(screen.getByRole('button', { name: 'Send Feedback (1)' })).toBeInTheDocument();
  });

  it('Feedback Mode에서 list 항목을 선택해 저장하면 Selected text 상태를 표시한다', async () => {
    renderWithSession();
    const markdown = '- Bullet item';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    const start = markdown.indexOf('Bullet item');
    selectSourceRange(article, start, start + 'Bullet item'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the list item.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    const panel = screen.getByRole('complementary', { name: 'Feedback list' });
    expect(panel).toHaveTextContent('Selected text');
    expect(panel).not.toHaveTextContent('Invalid selection');
  });

  it('Feedback Mode에서 ordered list 항목을 선택해 저장하면 Selected text 상태를 표시한다', async () => {
    renderWithSession();
    const markdown = '1. Number item';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    const start = markdown.indexOf('Number item');
    selectSourceRange(article, start, start + 'Number item'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the numbered item.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    const panel = screen.getByRole('complementary', { name: 'Feedback list' });
    expect(panel).toHaveTextContent('Selected text');
    expect(panel).not.toHaveTextContent('Invalid selection');
  });

  it('Feedback Mode에서 task list 항목을 선택해 저장하면 Selected text 상태를 표시한다', async () => {
    renderWithSession();
    const markdown = '- [x] Check item';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    const start = markdown.indexOf('Check item');
    selectSourceRange(article, start, start + 'Check item'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the checklist item.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    const panel = screen.getByRole('complementary', { name: 'Feedback list' });
    expect(panel).toHaveTextContent('Selected text');
    expect(panel).not.toHaveTextContent('Invalid selection');
  });

  it('Feedback Mode에서 code block을 선택해 저장하면 Selected text 상태를 표시한다', async () => {
    renderWithSession();
    const markdown = '```ts\nconst answer = 42;\n```';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    const start = markdown.indexOf('answer');
    await waitFor(() => expect(article.querySelector('[data-code-source-start]')).not.toBeNull());
    selectCodeSourceRange(article, start, start + 'answer'.length);
    expect(within(await screen.findByRole('dialog')).getByText('answer')).toBeVisible();
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the implementation.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    const panel = screen.getByRole('complementary', { name: 'Feedback list' });
    expect(panel).toHaveTextContent('Selected text');
    expect(panel).not.toHaveTextContent('Invalid selection');
    await waitFor(() => expect(article.querySelector('.feedback-code-highlight')).not.toBeNull());
  });

  it('Feedback Mode에서 code block feedback을 제출하면 선택 composer를 닫는다', async () => {
    renderWithSession();
    const markdown = '```ts\nconst answer = 42;\n```';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    const start = markdown.indexOf('const answer');
    await waitFor(() => expect(article.querySelector('[data-code-source-start]')).not.toBeNull());
    selectCodeSourceRange(article, start, start + 'const answer = 42;'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Keep this code.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Feedback on selection' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('Feedback Mode에서 list feedback을 제출한 뒤 다른 텍스트를 선택하면 새 composer를 표시한다', async () => {
    renderWithSession();
    const markdown = '- First item\n\nSecond paragraph';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    const firstStart = markdown.indexOf('First item');
    selectSourceRange(article, firstStart, firstStart + 'First item'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the first item.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Feedback on selection' }),
      ).not.toBeInTheDocument(),
    );

    const secondStart = markdown.indexOf('Second paragraph');
    selectSourceRange(article, secondStart, secondStart + 'Second paragraph'.length);

    expect(
      await screen.findByRole('textbox', { name: 'Feedback on selection' }),
    ).toBeInTheDocument();
  });

  it('드래그 종료가 문서 바깥에서 발생해도 취소 후 다른 영역을 다시 선택할 수 있다', async () => {
    renderWithSession();
    const markdown = 'First feedback area\n\nSecond feedback area';
    await editMarkdown(markdown);
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    const article = screen.getByTestId('annotated-markdown');
    await waitFor(() => expect(hasRenderedSourceMap(article)).toBe(true));
    const firstStart = markdown.indexOf('First feedback');
    selectSourceRange(article, firstStart, firstStart + 'First feedback'.length);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Feedback on selection' }), {
      target: { value: 'Review the first area.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Feedback on selection' }),
      ).not.toBeInTheDocument(),
    );

    const secondStart = markdown.indexOf('Second feedback');
    setSourceRange(article, secondStart, secondStart + 'Second feedback'.length);
    fireEvent.mouseDown(article);
    fireEvent.mouseUp(document.body);
    expect(
      await screen.findByRole('textbox', { name: 'Feedback on selection' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    setSourceRange(article, firstStart, firstStart + 'First feedback'.length);
    fireEvent.mouseDown(article);
    fireEvent.mouseUp(document.body);
    expect(
      await screen.findByRole('textbox', { name: 'Feedback on selection' }),
    ).toBeInTheDocument();
  });

  it('feedback을 전송하면 3초 뒤 현재 창을 닫는다', async () => {
    const socket = renderWithSession();
    await editMarkdown('# Review this');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Use a stronger title.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));
    const openSpy = vi.spyOn(window, 'open');
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => undefined);

    fireEvent.click(screen.getByRole('button', { name: 'Send Feedback (1)' }));
    expect(socket.send).toHaveBeenLastCalledWith(expect.stringContaining('"mode":"feedback"'));
    vi.useFakeTimers();
    await act(async () => {
      socket.emit(
        'message',
        JSON.stringify({
          type: 'prompt.result',
          submissionId: '00000000-0000-4000-8000-000000000004',
          status: 'accepted',
          prompt: '# Updated by agent',
        }),
      );
    });

    expect(screen.getByText('Sent')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent('This window will close in 3 seconds.');
    expect(openSpy).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_999);
    });
    expect(closeSpy).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(closeSpy).toHaveBeenCalledOnce();
  });

  it('feedback loop에서 Send Feedback을 누르면 피드백과 전체 Markdown을 현재 에이전트에 보낸다', async () => {
    const socket = renderWithSession('http://127.0.0.1:4321', '# Revised draft', true);
    await editMarkdown('# Final draft');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Keep the key details.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send Feedback (1)' }));

    expect(socket.send).toHaveBeenLastCalledWith(expect.stringContaining('"mode":"feedback"'));
    expect(socket.send).toHaveBeenLastCalledWith(expect.stringContaining('Keep the key details.'));
    expect(socket.send).toHaveBeenLastCalledWith(expect.stringContaining('# Final draft'));
  });

  it('feedback loop에서 Submit을 누르면 검토를 끝내고 현재 Markdown을 최종 제출한다', async () => {
    const socket = renderWithSession('http://127.0.0.1:4321', '# Revised draft', true);
    await editMarkdown('# Final draft');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Save this for later.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    expect(screen.getByRole('button', { name: 'Send Feedback (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: '# Final draft',
        mode: 'finish',
      }),
    );
  });

  it('빈 문서를 feedback loop에서 제출하면 확인을 요청한 뒤 빈 최종본을 보낸다', async () => {
    const socket = renderWithSession('http://127.0.0.1:4321', '', true);

    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('Submit an empty document?');
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('"mode":"finish"'));
    fireEvent.click(screen.getByRole('button', { name: 'Submit empty document' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: '',
        mode: 'finish',
      }),
    );
  });

  it('12,000자를 넘는 최종 문서는 전송하지 않고 길이 오류를 표시한다', async () => {
    const socket = renderWithSession('http://127.0.0.1:4321', '# Revised draft', true);
    await editMarkdown('x'.repeat(12_001));

    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(screen.getByRole('alert')).toHaveTextContent('12,000 characters or fewer');
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('"mode":"finish"'));
  });

  it('직렬화된 feedback이 12,000자를 넘으면 전송하지 않고 길이 오류를 표시한다', async () => {
    const socket = renderWithSession();
    await editMarkdown('x'.repeat(11_990));
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Clarify this document.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    fireEvent.click(screen.getByRole('button', { name: 'Send Feedback (1)' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Feedback must be 12,000 characters or fewer',
    );
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('"mode":"feedback"'));
  });

  it('제출 전에 미전송 feedback 경고에서 Approve anyway를 선택하면 일반 제출을 보낸다', async () => {
    const socket = renderWithSession();
    await editMarkdown('Submit this document');
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Ignore this for now.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve anyway' }));

    expect(socket.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        type: 'prompt.submit',
        submissionId: '00000000-0000-4000-8000-000000000004',
        prompt: 'Submit this document',
      }),
    );
  });
});

describe('그림 첨부', () => {
  it('이미지 저장이 끝난 뒤 저장된 Markdown을 제출한다', async () => {
    const gifBytes = Uint8Array.from(atob('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='), (char) =>
      char.charCodeAt(0),
    );
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(
      () =>
        ({
          arrayBuffer: async () => gifBytes.buffer.slice(0),
        }) as Blob,
    );
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ): void {
      Object.defineProperty(this, 'result', { value: 'data:image/gif;base64,R0lGODlh' });
      this.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
    });
    let resolveUpload!: (response: Response) => void;
    const uploadResponse = new Promise<Response>((resolve) => {
      resolveUpload = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(uploadResponse);
    vi.stubGlobal('fetch', fetchMock);
    const socket = renderWithSession('http://127.0.0.1:4321', 'Review this image', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const image = new File([gifBytes], 'paste.gif', { type: 'image/gif' });
    fireEvent.paste(editor, { clipboardData: { files: [image], items: [] } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('prompt.submit'));

    await act(async () => {
      resolveUpload({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ id: 'saved-image', extension: 'gif' }),
      } as Response);
      await uploadResponse;
    });

    await waitFor(() =>
      expect(socket.send).toHaveBeenLastCalledWith(
        JSON.stringify({
          type: 'prompt.submit',
          submissionId: '00000000-0000-4000-8000-000000000004',
          prompt: 'Review this image\n\n![paste.gif](.complex-prompt/attachments/saved-image.gif)',
        }),
      ),
    );
  });

  it('제출 대기 중 추가한 이미지도 모두 저장한 뒤 제출한다', async () => {
    const gifBytes = Uint8Array.from(atob('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='), (char) =>
      char.charCodeAt(0),
    );
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(
      () =>
        ({
          arrayBuffer: async () => gifBytes.buffer.slice(0),
        }) as Blob,
    );
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ): void {
      Object.defineProperty(this, 'result', { value: 'data:image/gif;base64,R0lGODlh' });
      this.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
    });
    const uploads: Array<{
      readonly promise: Promise<Response>;
      readonly resolve: (response: Response) => void;
    }> = [];
    const fetchMock = vi.fn().mockImplementation(() => {
      let resolveUpload!: (response: Response) => void;
      const promise = new Promise<Response>((resolve) => {
        resolveUpload = resolve;
      });
      uploads.push({ promise, resolve: resolveUpload });
      return promise;
    });
    vi.stubGlobal('fetch', fetchMock);
    const socket = renderWithSession('http://127.0.0.1:4321', 'Review these images', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const imageA = new File([gifBytes], 'first.gif', { type: 'image/gif' });
    const imageB = new File([gifBytes], 'second.gif', { type: 'image/gif' });
    fireEvent.paste(editor, { clipboardData: { files: [imageA], items: [] } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));
    fireEvent.paste(editor, { clipboardData: { files: [imageB], items: [] } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('prompt.submit'));

    await act(async () => {
      uploads[0]?.resolve({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ id: 'first-image', extension: 'gif' }),
      } as Response);
      await uploads[0]?.promise;
    });
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('prompt.submit'));

    await act(async () => {
      uploads[1]?.resolve({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ id: 'second-image', extension: 'gif' }),
      } as Response);
      await uploads[1]?.promise;
    });

    await waitFor(() =>
      expect(socket.send).toHaveBeenLastCalledWith(
        JSON.stringify({
          type: 'prompt.submit',
          submissionId: '00000000-0000-4000-8000-000000000004',
          prompt:
            'Review these images\n\n![first.gif](.complex-prompt/attachments/first-image.gif)\n\n![second.gif](.complex-prompt/attachments/second-image.gif)',
        }),
      ),
    );
  });

  it('이미지 저장에 실패하면 fallback 이미지로 바꾸고 다른 저장 결과와 함께 제출한다', async () => {
    const gifBytes = Uint8Array.from(atob('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='), (char) =>
      char.charCodeAt(0),
    );
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(
      () =>
        ({
          arrayBuffer: async () => gifBytes.buffer.slice(0),
        }) as Blob,
    );
    let readCount = 0;
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ): void {
      Object.defineProperty(this, 'result', {
        value: `data:image/gif;base64,R0lGODlh${readCount++}`,
      });
      this.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
    });
    const uploads: Array<{
      readonly promise: Promise<Response>;
      readonly resolve: (response: Response) => void;
    }> = [];
    const fetchMock = vi.fn().mockImplementation(() => {
      let resolveUpload!: (response: Response) => void;
      const promise = new Promise<Response>((resolve) => {
        resolveUpload = resolve;
      });
      uploads.push({ promise, resolve: resolveUpload });
      return promise;
    });
    vi.stubGlobal('fetch', fetchMock);
    const socket = renderWithSession('http://127.0.0.1:4321', 'Review both images', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const imageBBytes = gifBytes.slice();
    imageBBytes[imageBBytes.length - 1] = 0;
    const imageA = new File([gifBytes], 'same-name.gif', {
      type: 'image/gif',
      lastModified: 1,
    });
    const imageB = new File([imageBBytes], 'same-name.gif', {
      type: 'image/gif',
      lastModified: 1,
    });
    fireEvent.paste(editor, { clipboardData: { files: [imageA], items: [] } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));
    fireEvent.paste(editor, { clipboardData: { files: [imageB], items: [] } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    await act(async () => {
      uploads[0]?.resolve({
        ok: false,
        status: 500,
        text: async () => JSON.stringify({ error: 'Could not save same-name.gif.' }),
      } as Response);
      await uploads[0]?.promise;
    });
    await act(async () => {
      uploads[1]?.resolve({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ id: 'saved-image', extension: 'gif' }),
      } as Response);
      await uploads[1]?.promise;
    });

    await waitFor(() =>
      expect(socket.send).toHaveBeenLastCalledWith(
        JSON.stringify({
          type: 'prompt.submit',
          submissionId: '00000000-0000-4000-8000-000000000004',
          prompt:
            'Review both images\n\n![Image upload failed: same-name.gif](/image-upload-failed.svg)\n\n![same-name.gif](.complex-prompt/attachments/saved-image.gif)',
        }),
      ),
    );
  });

  it('이미지 읽기에 실패해도 fallback 이미지를 넣고 제출한다', async () => {
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ): void {
      this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>);
    });
    const socket = renderWithSession('http://127.0.0.1:4321', 'Review this image', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const image = new File(['image'], 'retry.gif', { type: 'image/gif', lastModified: 1 });
    fireEvent.paste(editor, { clipboardData: { files: [image], items: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));

    await waitFor(() =>
      expect(socket.send).toHaveBeenLastCalledWith(
        JSON.stringify({
          type: 'prompt.submit',
          submissionId: '00000000-0000-4000-8000-000000000004',
          prompt:
            'Review this image\n\n![Image upload failed: retry.gif](/image-upload-failed.svg)',
        }),
      ),
    );
  });

  it('이미지 저장이 끝난 뒤 Feedback의 Current Markdown을 제출한다', async () => {
    const gifBytes = Uint8Array.from(atob('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='), (char) =>
      char.charCodeAt(0),
    );
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(
      () =>
        ({
          arrayBuffer: async () => gifBytes.buffer.slice(0),
        }) as Blob,
    );
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ): void {
      Object.defineProperty(this, 'result', { value: 'data:image/gif;base64,R0lGODlh' });
      this.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
    });
    let resolveUpload!: (response: Response) => void;
    const uploadResponse = new Promise<Response>((resolve) => {
      resolveUpload = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(uploadResponse);
    vi.stubGlobal('fetch', fetchMock);
    const socket = renderWithSession('http://127.0.0.1:4321', 'Review this image', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const image = new File([gifBytes], 'feedback.gif', { type: 'image/gif' });
    fireEvent.paste(editor, { clipboardData: { files: [image], items: [] } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add global feedback' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Global feedback' }), {
      target: { value: 'Include the attached image.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feedback' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Edit Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to agent' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Unsent feedback');
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Send Feedback' }),
    );

    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('prompt.submit'));
    await act(async () => {
      resolveUpload({
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ id: 'feedback-image', extension: 'gif' }),
      } as Response);
      await uploadResponse;
    });

    await waitFor(() =>
      expect(socket.send).toHaveBeenLastCalledWith(
        JSON.stringify({
          type: 'prompt.submit',
          submissionId: '00000000-0000-4000-8000-000000000004',
          prompt:
            '## AI Feedback\n\n### Global feedback\n\nInclude the attached image.\n\n### Current Markdown\n\nReview this image\n\n![feedback.gif](.complex-prompt/attachments/feedback-image.gif)',
          mode: 'feedback',
        }),
      ),
    );
  });

  it('25 MB를 넘는 이미지는 읽지 않고 fallback 이미지로 대체한다', async () => {
    const readAsDataURL = vi.spyOn(FileReader.prototype, 'readAsDataURL');
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(12, 24, 320, 180),
    );
    const socket = renderWithSession();
    const editor = await screen.findByRole('textbox', { name: 'Command' });
    const image = new File(['image'], 'large.png', { type: 'image/png' });
    Object.defineProperty(image, 'size', { value: 25 * 1024 * 1024 + 1 });
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [image], items: [] } });

    editor.dispatchEvent(paste);

    await waitFor(() => {
      const fallbackPreview = document.querySelector<HTMLImageElement>(
        '.media-embed-frame img[alt="Image upload failed: large.png"]',
      );
      expect(fallbackPreview).toHaveAttribute('src', '/image-upload-failed.svg');
    });
    expect(readAsDataURL).not.toHaveBeenCalled();
    expect(socket.send).not.toHaveBeenCalledWith(expect.stringContaining('prompt.submit'));
  });

  it('일반 이미지에는 그림 편집 버튼을 표시하지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderWithSession('http://127.0.0.1:4321', '![사진](https://example.com/photo.png)', false, {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    });
    const image = await screen.findByAltText('사진');

    fireEvent.pointerMove(image);

    expect(screen.queryByRole('button', { name: 'Edit drawing' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('편집 데이터가 없는 첨부 이미지는 그림 편집 버튼을 표시하지 않는다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'X-Attachment-Editable': 'false' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const id = '00000000-0000-4000-8000-000000000009';
    const attachment = {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    };
    renderWithSession(
      'http://127.0.0.1:4321',
      `![사진](.complex-prompt/attachments/${id}.png)`,
      false,
      attachment,
    );
    const image = await screen.findByAltText('사진');

    fireEvent.pointerMove(image);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      `${attachment.url}/${id}.json?token=${attachment.token}`,
      { method: 'HEAD' },
    );
    expect(screen.queryByRole('button', { name: 'Edit drawing' })).not.toBeInTheDocument();
  });

  it('연필 버튼을 누르면 불러온 편집 데이터를 그림 편집기에 표시한다', async () => {
    const id = '00000000-0000-4000-8000-000000000010';
    const attachment = {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    };
    const scene = '{"elements":[]}';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'X-Attachment-Editable': 'true' }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => scene });
    vi.stubGlobal('fetch', fetchMock);
    renderWithSession(
      'http://127.0.0.1:4321',
      `![그림](.complex-prompt/attachments/${id}.png)`,
      false,
      attachment,
    );
    const image = await screen.findByAltText('그림');
    fireEvent.pointerMove(image);

    const editButton = await screen.findByRole('button', { name: 'Edit drawing' });
    fireEvent.click(editButton);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${attachment.url}/${id}.json?token=${attachment.token}`,
    );
    expect(await screen.findByTestId('drawing-scene')).toHaveTextContent(scene);
  });

  it('수정한 그림을 저장하면 편집기와 문서 미리보기에 새 이미지를 표시한다', async () => {
    const id = '00000000-0000-4000-8000-000000000012';
    const attachment = {
      url: 'http://127.0.0.1:8765/_complex-prompt/attachments',
      token: 'a'.repeat(32),
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const requestUrl =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const { pathname } = new URL(requestUrl, window.location.href);
      if (init?.method === 'HEAD' && pathname.endsWith('.png')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'Content-Type': 'image/png' }),
        } as Response);
      }
      if (init?.method === 'HEAD' && pathname.endsWith('.json')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'X-Attachment-Editable': 'true' }),
        } as Response);
      }
      if (init?.method === undefined && pathname.endsWith('.json')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () => '{"elements":[]}',
        } as Response);
      }
      if (init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          status: 201,
          text: async () => JSON.stringify({ id }),
        } as Response);
      }
      return Promise.reject(
        new Error(`Unexpected fetch request: ${init?.method ?? 'GET'} ${requestUrl}`),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(12, 24, 320, 180),
    );
    renderWithSession(
      'http://127.0.0.1:4321',
      `![그림](.complex-prompt/attachments/${id}.png)`,
      false,
      attachment,
    );
    const image = await screen.findByAltText('그림');

    fireEvent.pointerMove(image);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit drawing' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save mocked drawing' }));

    const updatedImageUrl = `${attachment.url}/${id}.png?token=${attachment.token}&refresh=1`;
    await waitFor(() =>
      expect(
        document.querySelector('.markdown-editor .media-embed-frame img[alt="그림"]'),
      ).toHaveAttribute('src', updatedImageUrl),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'AI Feedback Mode' }));

    await waitFor(() =>
      expect(
        document.querySelector('.annotated-markdown .media-embed-frame img[alt="그림"]'),
      ).toHaveAttribute('src', updatedImageUrl),
    );
  });
});
