import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isAbsolute } from 'node:path';

const script = fileURLToPath(new URL('./renderer.py', import.meta.url));

// A single outstanding frame per pipe. Kill and replace the pipe after a timeout.
export class RenderWorker {
  constructor(python, timeout = 45000, origin = false) {
    this.script = origin ? fileURLToPath(new URL('./origin_worker.py', import.meta.url)) : script;
    this.python = python;
    this.timeout = timeout;
    this.queue = Promise.resolve();
    this.count = 0;
  }
  execute(input) {
    if (this.closed || this.count >= 8) return Promise.reject(Error('渲染服务已关闭或队列已满'));
    this.count++;
    const task = this.queue.then(() => this.send(input));
    this.queue = task
      .catch(() => {})
      .finally(() => {
        this.count--;
      });
    return task;
  }
  start() {
    const exe = this.python();
    if (!exe || !isAbsolute(exe)) throw Error('请先配置母插件 Python 环境');
    const child = spawn(exe, ['-I', '-u', '-X', 'utf8', this.script], {
      cwd: fileURLToPath(new URL('.', import.meta.url)),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child = child;
    let buffer = '';
    let missing = false;
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      if (chunk.includes('ModuleNotFoundError')) missing = true;
    });
    const fail = () => {
      if (this.child !== child) return;
      this.child = null;
      child.kill();
      this.finish?.(
        Error(missing ? '请在母插件环境安装 Matplotlib 和 NumPy' : 'Python 进程已退出，请检查运行环境'),
      );
    };
    child.on('error', fail).on('close', fail);
    child.stdin.on('error', fail);
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      if (this.child !== child) return;
      buffer += chunk;
      if (buffer.length > 24 * 1024 * 1024) return fail();
      if (!buffer.endsWith('\n')) return;
      try {
        const { value, error } = JSON.parse(buffer);
        buffer = '';
        this.finish?.(error ? Error(error) : null, value);
      } catch {
        fail();
      }
    });
    return child;
  }
  send(input) {
    if (this.closed) throw Error('绘图服务已关闭');
    const data = JSON.stringify(input);
    const child = this.child ?? this.start();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop('绘图超时，请减少数据量'), this.timeout);
      this.finish = (error, value) => {
        clearTimeout(timer);
        this.finish = null;
        if (error) reject(error);
        else resolve(value);
      };
      child.stdin.write(data + '\n');
    });
  }
  stop(message) {
    const child = this.child;
    this.child = null;
    child?.kill();
    this.finish?.(Error(message));
  }
  dispose() {
    this.closed = true;
    this.stop('绘图服务已关闭');
  }
}
