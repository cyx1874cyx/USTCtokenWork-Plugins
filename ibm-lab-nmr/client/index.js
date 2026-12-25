window.__ModuleLoader__.load({ id: "@ibm-lab/nmr", factory: (require) => { var module = { exports: {} }; var exports = module.exports; Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/jszip/dist/jszip.min.js
var require_jszip_min = __commonJS({
  "node_modules/jszip/dist/jszip.min.js"(exports, module2) {
    !function(e) {
      if ("object" == typeof exports && "undefined" != typeof module2) module2.exports = e();
      else if ("function" == typeof define && define.amd) define([], e);
      else {
        ("undefined" != typeof window ? window : "undefined" != typeof global ? global : "undefined" != typeof self ? self : this).JSZip = e();
      }
    }(function() {
      return function s(a, o, h2) {
        function u(r, e2) {
          if (!o[r]) {
            if (!a[r]) {
              var t = "function" == typeof require && require;
              if (!e2 && t) return t(r, true);
              if (l) return l(r, true);
              var n = new Error("Cannot find module '" + r + "'");
              throw n.code = "MODULE_NOT_FOUND", n;
            }
            var i = o[r] = { exports: {} };
            a[r][0].call(i.exports, function(e3) {
              var t2 = a[r][1][e3];
              return u(t2 || e3);
            }, i, i.exports, s, a, o, h2);
          }
          return o[r].exports;
        }
        for (var l = "function" == typeof require && require, e = 0; e < h2.length; e++) u(h2[e]);
        return u;
      }({ 1: [function(e, t, r) {
        "use strict";
        var d = e("./utils"), c = e("./support"), p = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
        r.encode = function(e2) {
          for (var t2, r2, n, i, s, a, o, h2 = [], u = 0, l = e2.length, f = l, c2 = "string" !== d.getTypeOf(e2); u < e2.length; ) f = l - u, n = c2 ? (t2 = e2[u++], r2 = u < l ? e2[u++] : 0, u < l ? e2[u++] : 0) : (t2 = e2.charCodeAt(u++), r2 = u < l ? e2.charCodeAt(u++) : 0, u < l ? e2.charCodeAt(u++) : 0), i = t2 >> 2, s = (3 & t2) << 4 | r2 >> 4, a = 1 < f ? (15 & r2) << 2 | n >> 6 : 64, o = 2 < f ? 63 & n : 64, h2.push(p.charAt(i) + p.charAt(s) + p.charAt(a) + p.charAt(o));
          return h2.join("");
        }, r.decode = function(e2) {
          var t2, r2, n, i, s, a, o = 0, h2 = 0, u = "data:";
          if (e2.substr(0, u.length) === u) throw new Error("Invalid base64 input, it looks like a data url.");
          var l, f = 3 * (e2 = e2.replace(/[^A-Za-z0-9+/=]/g, "")).length / 4;
          if (e2.charAt(e2.length - 1) === p.charAt(64) && f--, e2.charAt(e2.length - 2) === p.charAt(64) && f--, f % 1 != 0) throw new Error("Invalid base64 input, bad content length.");
          for (l = c.uint8array ? new Uint8Array(0 | f) : new Array(0 | f); o < e2.length; ) t2 = p.indexOf(e2.charAt(o++)) << 2 | (i = p.indexOf(e2.charAt(o++))) >> 4, r2 = (15 & i) << 4 | (s = p.indexOf(e2.charAt(o++))) >> 2, n = (3 & s) << 6 | (a = p.indexOf(e2.charAt(o++))), l[h2++] = t2, 64 !== s && (l[h2++] = r2), 64 !== a && (l[h2++] = n);
          return l;
        };
      }, { "./support": 30, "./utils": 32 }], 2: [function(e, t, r) {
        "use strict";
        var n = e("./external"), i = e("./stream/DataWorker"), s = e("./stream/Crc32Probe"), a = e("./stream/DataLengthProbe");
        function o(e2, t2, r2, n2, i2) {
          this.compressedSize = e2, this.uncompressedSize = t2, this.crc32 = r2, this.compression = n2, this.compressedContent = i2;
        }
        o.prototype = { getContentWorker: function() {
          var e2 = new i(n.Promise.resolve(this.compressedContent)).pipe(this.compression.uncompressWorker()).pipe(new a("data_length")), t2 = this;
          return e2.on("end", function() {
            if (this.streamInfo.data_length !== t2.uncompressedSize) throw new Error("Bug : uncompressed data size mismatch");
          }), e2;
        }, getCompressedWorker: function() {
          return new i(n.Promise.resolve(this.compressedContent)).withStreamInfo("compressedSize", this.compressedSize).withStreamInfo("uncompressedSize", this.uncompressedSize).withStreamInfo("crc32", this.crc32).withStreamInfo("compression", this.compression);
        } }, o.createWorkerFrom = function(e2, t2, r2) {
          return e2.pipe(new s()).pipe(new a("uncompressedSize")).pipe(t2.compressWorker(r2)).pipe(new a("compressedSize")).withStreamInfo("compression", t2);
        }, t.exports = o;
      }, { "./external": 6, "./stream/Crc32Probe": 25, "./stream/DataLengthProbe": 26, "./stream/DataWorker": 27 }], 3: [function(e, t, r) {
        "use strict";
        var n = e("./stream/GenericWorker");
        r.STORE = { magic: "\0\0", compressWorker: function() {
          return new n("STORE compression");
        }, uncompressWorker: function() {
          return new n("STORE decompression");
        } }, r.DEFLATE = e("./flate");
      }, { "./flate": 7, "./stream/GenericWorker": 28 }], 4: [function(e, t, r) {
        "use strict";
        var n = e("./utils");
        var o = function() {
          for (var e2, t2 = [], r2 = 0; r2 < 256; r2++) {
            e2 = r2;
            for (var n2 = 0; n2 < 8; n2++) e2 = 1 & e2 ? 3988292384 ^ e2 >>> 1 : e2 >>> 1;
            t2[r2] = e2;
          }
          return t2;
        }();
        t.exports = function(e2, t2) {
          return void 0 !== e2 && e2.length ? "string" !== n.getTypeOf(e2) ? function(e3, t3, r2, n2) {
            var i = o, s = n2 + r2;
            e3 ^= -1;
            for (var a = n2; a < s; a++) e3 = e3 >>> 8 ^ i[255 & (e3 ^ t3[a])];
            return -1 ^ e3;
          }(0 | t2, e2, e2.length, 0) : function(e3, t3, r2, n2) {
            var i = o, s = n2 + r2;
            e3 ^= -1;
            for (var a = n2; a < s; a++) e3 = e3 >>> 8 ^ i[255 & (e3 ^ t3.charCodeAt(a))];
            return -1 ^ e3;
          }(0 | t2, e2, e2.length, 0) : 0;
        };
      }, { "./utils": 32 }], 5: [function(e, t, r) {
        "use strict";
        r.base64 = false, r.binary = false, r.dir = false, r.createFolders = true, r.date = null, r.compression = null, r.compressionOptions = null, r.comment = null, r.unixPermissions = null, r.dosPermissions = null;
      }, {}], 6: [function(e, t, r) {
        "use strict";
        var n = null;
        n = "undefined" != typeof Promise ? Promise : e("lie"), t.exports = { Promise: n };
      }, { lie: 37 }], 7: [function(e, t, r) {
        "use strict";
        var n = "undefined" != typeof Uint8Array && "undefined" != typeof Uint16Array && "undefined" != typeof Uint32Array, i = e("pako"), s = e("./utils"), a = e("./stream/GenericWorker"), o = n ? "uint8array" : "array";
        function h2(e2, t2) {
          a.call(this, "FlateWorker/" + e2), this._pako = null, this._pakoAction = e2, this._pakoOptions = t2, this.meta = {};
        }
        r.magic = "\b\0", s.inherits(h2, a), h2.prototype.processChunk = function(e2) {
          this.meta = e2.meta, null === this._pako && this._createPako(), this._pako.push(s.transformTo(o, e2.data), false);
        }, h2.prototype.flush = function() {
          a.prototype.flush.call(this), null === this._pako && this._createPako(), this._pako.push([], true);
        }, h2.prototype.cleanUp = function() {
          a.prototype.cleanUp.call(this), this._pako = null;
        }, h2.prototype._createPako = function() {
          this._pako = new i[this._pakoAction]({ raw: true, level: this._pakoOptions.level || -1 });
          var t2 = this;
          this._pako.onData = function(e2) {
            t2.push({ data: e2, meta: t2.meta });
          };
        }, r.compressWorker = function(e2) {
          return new h2("Deflate", e2);
        }, r.uncompressWorker = function() {
          return new h2("Inflate", {});
        };
      }, { "./stream/GenericWorker": 28, "./utils": 32, pako: 38 }], 8: [function(e, t, r) {
        "use strict";
        function A(e2, t2) {
          var r2, n2 = "";
          for (r2 = 0; r2 < t2; r2++) n2 += String.fromCharCode(255 & e2), e2 >>>= 8;
          return n2;
        }
        function n(e2, t2, r2, n2, i2, s2) {
          var a, o, h2 = e2.file, u = e2.compression, l = s2 !== O.utf8encode, f = I.transformTo("string", s2(h2.name)), c = I.transformTo("string", O.utf8encode(h2.name)), d = h2.comment, p = I.transformTo("string", s2(d)), m = I.transformTo("string", O.utf8encode(d)), _ = c.length !== h2.name.length, g = m.length !== d.length, b = "", v = "", y = "", w = h2.dir, k = h2.date, x = { crc32: 0, compressedSize: 0, uncompressedSize: 0 };
          t2 && !r2 || (x.crc32 = e2.crc32, x.compressedSize = e2.compressedSize, x.uncompressedSize = e2.uncompressedSize);
          var S = 0;
          t2 && (S |= 8), l || !_ && !g || (S |= 2048);
          var z = 0, C = 0;
          w && (z |= 16), "UNIX" === i2 ? (C = 798, z |= function(e3, t3) {
            var r3 = e3;
            return e3 || (r3 = t3 ? 16893 : 33204), (65535 & r3) << 16;
          }(h2.unixPermissions, w)) : (C = 20, z |= function(e3) {
            return 63 & (e3 || 0);
          }(h2.dosPermissions)), a = k.getUTCHours(), a <<= 6, a |= k.getUTCMinutes(), a <<= 5, a |= k.getUTCSeconds() / 2, o = k.getUTCFullYear() - 1980, o <<= 4, o |= k.getUTCMonth() + 1, o <<= 5, o |= k.getUTCDate(), _ && (v = A(1, 1) + A(B(f), 4) + c, b += "up" + A(v.length, 2) + v), g && (y = A(1, 1) + A(B(p), 4) + m, b += "uc" + A(y.length, 2) + y);
          var E = "";
          return E += "\n\0", E += A(S, 2), E += u.magic, E += A(a, 2), E += A(o, 2), E += A(x.crc32, 4), E += A(x.compressedSize, 4), E += A(x.uncompressedSize, 4), E += A(f.length, 2), E += A(b.length, 2), { fileRecord: R.LOCAL_FILE_HEADER + E + f + b, dirRecord: R.CENTRAL_FILE_HEADER + A(C, 2) + E + A(p.length, 2) + "\0\0\0\0" + A(z, 4) + A(n2, 4) + f + b + p };
        }
        var I = e("../utils"), i = e("../stream/GenericWorker"), O = e("../utf8"), B = e("../crc32"), R = e("../signature");
        function s(e2, t2, r2, n2) {
          i.call(this, "ZipFileWorker"), this.bytesWritten = 0, this.zipComment = t2, this.zipPlatform = r2, this.encodeFileName = n2, this.streamFiles = e2, this.accumulate = false, this.contentBuffer = [], this.dirRecords = [], this.currentSourceOffset = 0, this.entriesCount = 0, this.currentFile = null, this._sources = [];
        }
        I.inherits(s, i), s.prototype.push = function(e2) {
          var t2 = e2.meta.percent || 0, r2 = this.entriesCount, n2 = this._sources.length;
          this.accumulate ? this.contentBuffer.push(e2) : (this.bytesWritten += e2.data.length, i.prototype.push.call(this, { data: e2.data, meta: { currentFile: this.currentFile, percent: r2 ? (t2 + 100 * (r2 - n2 - 1)) / r2 : 100 } }));
        }, s.prototype.openedSource = function(e2) {
          this.currentSourceOffset = this.bytesWritten, this.currentFile = e2.file.name;
          var t2 = this.streamFiles && !e2.file.dir;
          if (t2) {
            var r2 = n(e2, t2, false, this.currentSourceOffset, this.zipPlatform, this.encodeFileName);
            this.push({ data: r2.fileRecord, meta: { percent: 0 } });
          } else this.accumulate = true;
        }, s.prototype.closedSource = function(e2) {
          this.accumulate = false;
          var t2 = this.streamFiles && !e2.file.dir, r2 = n(e2, t2, true, this.currentSourceOffset, this.zipPlatform, this.encodeFileName);
          if (this.dirRecords.push(r2.dirRecord), t2) this.push({ data: function(e3) {
            return R.DATA_DESCRIPTOR + A(e3.crc32, 4) + A(e3.compressedSize, 4) + A(e3.uncompressedSize, 4);
          }(e2), meta: { percent: 100 } });
          else for (this.push({ data: r2.fileRecord, meta: { percent: 0 } }); this.contentBuffer.length; ) this.push(this.contentBuffer.shift());
          this.currentFile = null;
        }, s.prototype.flush = function() {
          for (var e2 = this.bytesWritten, t2 = 0; t2 < this.dirRecords.length; t2++) this.push({ data: this.dirRecords[t2], meta: { percent: 100 } });
          var r2 = this.bytesWritten - e2, n2 = function(e3, t3, r3, n3, i2) {
            var s2 = I.transformTo("string", i2(n3));
            return R.CENTRAL_DIRECTORY_END + "\0\0\0\0" + A(e3, 2) + A(e3, 2) + A(t3, 4) + A(r3, 4) + A(s2.length, 2) + s2;
          }(this.dirRecords.length, r2, e2, this.zipComment, this.encodeFileName);
          this.push({ data: n2, meta: { percent: 100 } });
        }, s.prototype.prepareNextSource = function() {
          this.previous = this._sources.shift(), this.openedSource(this.previous.streamInfo), this.isPaused ? this.previous.pause() : this.previous.resume();
        }, s.prototype.registerPrevious = function(e2) {
          this._sources.push(e2);
          var t2 = this;
          return e2.on("data", function(e3) {
            t2.processChunk(e3);
          }), e2.on("end", function() {
            t2.closedSource(t2.previous.streamInfo), t2._sources.length ? t2.prepareNextSource() : t2.end();
          }), e2.on("error", function(e3) {
            t2.error(e3);
          }), this;
        }, s.prototype.resume = function() {
          return !!i.prototype.resume.call(this) && (!this.previous && this._sources.length ? (this.prepareNextSource(), true) : this.previous || this._sources.length || this.generatedError ? void 0 : (this.end(), true));
        }, s.prototype.error = function(e2) {
          var t2 = this._sources;
          if (!i.prototype.error.call(this, e2)) return false;
          for (var r2 = 0; r2 < t2.length; r2++) try {
            t2[r2].error(e2);
          } catch (e3) {
          }
          return true;
        }, s.prototype.lock = function() {
          i.prototype.lock.call(this);
          for (var e2 = this._sources, t2 = 0; t2 < e2.length; t2++) e2[t2].lock();
        }, t.exports = s;
      }, { "../crc32": 4, "../signature": 23, "../stream/GenericWorker": 28, "../utf8": 31, "../utils": 32 }], 9: [function(e, t, r) {
        "use strict";
        var u = e("../compressions"), n = e("./ZipFileWorker");
        r.generateWorker = function(e2, a, t2) {
          var o = new n(a.streamFiles, t2, a.platform, a.encodeFileName), h2 = 0;
          try {
            e2.forEach(function(e3, t3) {
              h2++;
              var r2 = function(e4, t4) {
                var r3 = e4 || t4, n3 = u[r3];
                if (!n3) throw new Error(r3 + " is not a valid compression method !");
                return n3;
              }(t3.options.compression, a.compression), n2 = t3.options.compressionOptions || a.compressionOptions || {}, i = t3.dir, s = t3.date;
              t3._compressWorker(r2, n2).withStreamInfo("file", { name: e3, dir: i, date: s, comment: t3.comment || "", unixPermissions: t3.unixPermissions, dosPermissions: t3.dosPermissions }).pipe(o);
            }), o.entriesCount = h2;
          } catch (e3) {
            o.error(e3);
          }
          return o;
        };
      }, { "../compressions": 3, "./ZipFileWorker": 8 }], 10: [function(e, t, r) {
        "use strict";
        function n() {
          if (!(this instanceof n)) return new n();
          if (arguments.length) throw new Error("The constructor with parameters has been removed in JSZip 3.0, please check the upgrade guide.");
          this.files = /* @__PURE__ */ Object.create(null), this.comment = null, this.root = "", this.clone = function() {
            var e2 = new n();
            for (var t2 in this) "function" != typeof this[t2] && (e2[t2] = this[t2]);
            return e2;
          };
        }
        (n.prototype = e("./object")).loadAsync = e("./load"), n.support = e("./support"), n.defaults = e("./defaults"), n.version = "3.10.2", n.loadAsync = function(e2, t2) {
          return new n().loadAsync(e2, t2);
        }, n.external = e("./external"), t.exports = n;
      }, { "./defaults": 5, "./external": 6, "./load": 11, "./object": 15, "./support": 30 }], 11: [function(e, t, r) {
        "use strict";
        var u = e("./utils"), i = e("./external"), n = e("./utf8"), s = e("./zipEntries"), a = e("./stream/Crc32Probe"), l = e("./nodejsUtils");
        function f(n2) {
          return new i.Promise(function(e2, t2) {
            var r2 = n2.decompressed.getContentWorker().pipe(new a());
            r2.on("error", function(e3) {
              t2(e3);
            }).on("end", function() {
              r2.streamInfo.crc32 !== n2.decompressed.crc32 ? t2(new Error("Corrupted zip : CRC32 mismatch")) : e2();
            }).resume();
          });
        }
        t.exports = function(e2, o) {
          var h2 = this;
          return o = u.extend(o || {}, { base64: false, checkCRC32: false, optimizedBinaryString: false, createFolders: false, decodeFileName: n.utf8decode }), l.isNode && l.isStream(e2) ? i.Promise.reject(new Error("JSZip can't accept a stream when loading a zip file.")) : u.prepareContent("the loaded zip file", e2, true, o.optimizedBinaryString, o.base64).then(function(e3) {
            var t2 = new s(o);
            return t2.load(e3), t2;
          }).then(function(e3) {
            var t2 = [i.Promise.resolve(e3)], r2 = e3.files;
            if (o.checkCRC32) for (var n2 = 0; n2 < r2.length; n2++) t2.push(f(r2[n2]));
            return i.Promise.all(t2);
          }).then(function(e3) {
            for (var t2 = e3.shift(), r2 = t2.files, n2 = 0; n2 < r2.length; n2++) {
              var i2 = r2[n2], s2 = i2.fileNameStr, a2 = u.resolve(i2.fileNameStr);
              h2.file(a2, i2.decompressed, { binary: true, optimizedBinaryString: true, date: i2.date, dir: i2.dir, comment: i2.fileCommentStr.length ? i2.fileCommentStr : null, unixPermissions: i2.unixPermissions, dosPermissions: i2.dosPermissions, createFolders: o.createFolders }), i2.dir || (h2.file(a2).unsafeOriginalName = s2);
            }
            return t2.zipComment.length && (h2.comment = t2.zipComment), h2;
          });
        };
      }, { "./external": 6, "./nodejsUtils": 14, "./stream/Crc32Probe": 25, "./utf8": 31, "./utils": 32, "./zipEntries": 33 }], 12: [function(e, t, r) {
        "use strict";
        var n = e("../utils"), i = e("../stream/GenericWorker");
        function s(e2, t2) {
          i.call(this, "Nodejs stream input adapter for " + e2), this._upstreamEnded = false, this._bindStream(t2);
        }
        n.inherits(s, i), s.prototype._bindStream = function(e2) {
          var t2 = this;
          (this._stream = e2).pause(), e2.on("data", function(e3) {
            t2.push({ data: e3, meta: { percent: 0 } });
          }).on("error", function(e3) {
            t2.isPaused ? this.generatedError = e3 : t2.error(e3);
          }).on("end", function() {
            t2.isPaused ? t2._upstreamEnded = true : t2.end();
          });
        }, s.prototype.pause = function() {
          return !!i.prototype.pause.call(this) && (this._stream.pause(), true);
        }, s.prototype.resume = function() {
          return !!i.prototype.resume.call(this) && (this._upstreamEnded ? this.end() : this._stream.resume(), true);
        }, t.exports = s;
      }, { "../stream/GenericWorker": 28, "../utils": 32 }], 13: [function(e, t, r) {
        "use strict";
        var i = e("readable-stream").Readable;
        function n(e2, t2, r2) {
          i.call(this, t2), this._helper = e2;
          var n2 = this;
          e2.on("data", function(e3, t3) {
            n2.push(e3) || n2._helper.pause(), r2 && r2(t3);
          }).on("error", function(e3) {
            n2.emit("error", e3);
          }).on("end", function() {
            n2.push(null);
          });
        }
        e("../utils").inherits(n, i), n.prototype._read = function() {
          this._helper.resume();
        }, t.exports = n;
      }, { "../utils": 32, "readable-stream": 16 }], 14: [function(e, t, r) {
        "use strict";
        t.exports = { isNode: "undefined" != typeof Buffer, newBufferFrom: function(e2, t2) {
          if (Buffer.from && Buffer.from !== Uint8Array.from) return Buffer.from(e2, t2);
          if ("number" == typeof e2) throw new Error('The "data" argument must not be a number');
          return new Buffer(e2, t2);
        }, allocBuffer: function(e2) {
          if (Buffer.alloc) return Buffer.alloc(e2);
          var t2 = new Buffer(e2);
          return t2.fill(0), t2;
        }, isBuffer: function(e2) {
          return Buffer.isBuffer(e2);
        }, isStream: function(e2) {
          return e2 && "function" == typeof e2.on && "function" == typeof e2.pause && "function" == typeof e2.resume;
        } };
      }, {}], 15: [function(e, t, r) {
        "use strict";
        function s(e2, t2, r2) {
          var n2, i2 = u.getTypeOf(t2), s2 = u.extend(r2 || {}, f);
          s2.date = s2.date || /* @__PURE__ */ new Date(), null !== s2.compression && (s2.compression = s2.compression.toUpperCase()), "string" == typeof s2.unixPermissions && (s2.unixPermissions = parseInt(s2.unixPermissions, 8)), s2.unixPermissions && 16384 & s2.unixPermissions && (s2.dir = true), s2.dosPermissions && 16 & s2.dosPermissions && (s2.dir = true), s2.dir && (e2 = g(e2)), s2.createFolders && (n2 = _(e2)) && b.call(this, n2, true);
          var a2 = "string" === i2 && false === s2.binary && false === s2.base64;
          r2 && void 0 !== r2.binary || (s2.binary = !a2), (t2 instanceof c && 0 === t2.uncompressedSize || s2.dir || !t2 || 0 === t2.length) && (s2.base64 = false, s2.binary = true, t2 = "", s2.compression = "STORE", i2 = "string");
          var o2 = null;
          o2 = t2 instanceof c || t2 instanceof l ? t2 : p.isNode && p.isStream(t2) ? new m(e2, t2) : u.prepareContent(e2, t2, s2.binary, s2.optimizedBinaryString, s2.base64);
          var h3 = new d(e2, o2, s2);
          this.files[e2] = h3;
        }
        var i = e("./utf8"), u = e("./utils"), l = e("./stream/GenericWorker"), a = e("./stream/StreamHelper"), f = e("./defaults"), c = e("./compressedObject"), d = e("./zipObject"), o = e("./generate"), p = e("./nodejsUtils"), m = e("./nodejs/NodejsStreamInputAdapter"), _ = function(e2) {
          "/" === e2.slice(-1) && (e2 = e2.substring(0, e2.length - 1));
          var t2 = e2.lastIndexOf("/");
          return 0 < t2 ? e2.substring(0, t2) : "";
        }, g = function(e2) {
          return "/" !== e2.slice(-1) && (e2 += "/"), e2;
        }, b = function(e2, t2) {
          return t2 = void 0 !== t2 ? t2 : f.createFolders, e2 = g(e2), this.files[e2] || s.call(this, e2, null, { dir: true, createFolders: t2 }), this.files[e2];
        };
        function h2(e2) {
          return "[object RegExp]" === Object.prototype.toString.call(e2);
        }
        var n = { load: function() {
          throw new Error("This method has been removed in JSZip 3.0, please check the upgrade guide.");
        }, forEach: function(e2) {
          var t2, r2, n2;
          for (t2 in this.files) n2 = this.files[t2], (r2 = t2.slice(this.root.length, t2.length)) && t2.slice(0, this.root.length) === this.root && e2(r2, n2);
        }, filter: function(r2) {
          var n2 = [];
          return this.forEach(function(e2, t2) {
            r2(e2, t2) && n2.push(t2);
          }), n2;
        }, file: function(e2, t2, r2) {
          if (1 !== arguments.length) return e2 = this.root + e2, s.call(this, e2, t2, r2), this;
          if (h2(e2)) {
            var n2 = e2;
            return this.filter(function(e3, t3) {
              return !t3.dir && n2.test(e3);
            });
          }
          var i2 = this.files[this.root + e2];
          return i2 && !i2.dir ? i2 : null;
        }, folder: function(r2) {
          if (!r2) return this;
          if (h2(r2)) return this.filter(function(e3, t3) {
            return t3.dir && r2.test(e3);
          });
          var e2 = this.root + r2, t2 = b.call(this, e2), n2 = this.clone();
          return n2.root = t2.name, n2;
        }, remove: function(r2) {
          r2 = this.root + r2;
          var e2 = this.files[r2];
          if (e2 || ("/" !== r2.slice(-1) && (r2 += "/"), e2 = this.files[r2]), e2 && !e2.dir) delete this.files[r2];
          else for (var t2 = this.filter(function(e3, t3) {
            return t3.name.slice(0, r2.length) === r2;
          }), n2 = 0; n2 < t2.length; n2++) delete this.files[t2[n2].name];
          return this;
        }, generate: function() {
          throw new Error("This method has been removed in JSZip 3.0, please check the upgrade guide.");
        }, generateInternalStream: function(e2) {
          var t2, r2 = {};
          try {
            if ((r2 = u.extend(e2 || {}, { streamFiles: false, compression: "STORE", compressionOptions: null, type: "", platform: "DOS", comment: null, mimeType: "application/zip", encodeFileName: i.utf8encode })).type = r2.type.toLowerCase(), r2.compression = r2.compression.toUpperCase(), "binarystring" === r2.type && (r2.type = "string"), !r2.type) throw new Error("No output type specified.");
            u.checkSupport(r2.type), "darwin" !== r2.platform && "freebsd" !== r2.platform && "linux" !== r2.platform && "sunos" !== r2.platform || (r2.platform = "UNIX"), "win32" === r2.platform && (r2.platform = "DOS");
            var n2 = r2.comment || this.comment || "";
            t2 = o.generateWorker(this, r2, n2);
          } catch (e3) {
            (t2 = new l("error")).error(e3);
          }
          return new a(t2, r2.type || "string", r2.mimeType);
        }, generateAsync: function(e2, t2) {
          return this.generateInternalStream(e2).accumulate(t2);
        }, generateNodeStream: function(e2, t2) {
          return (e2 = e2 || {}).type || (e2.type = "nodebuffer"), this.generateInternalStream(e2).toNodejsStream(t2);
        } };
        t.exports = n;
      }, { "./compressedObject": 2, "./defaults": 5, "./generate": 9, "./nodejs/NodejsStreamInputAdapter": 12, "./nodejsUtils": 14, "./stream/GenericWorker": 28, "./stream/StreamHelper": 29, "./utf8": 31, "./utils": 32, "./zipObject": 35 }], 16: [function(e, t, r) {
        "use strict";
        t.exports = e("stream");
      }, { stream: void 0 }], 17: [function(e, t, r) {
        "use strict";
        var n = e("./DataReader");
        function i(e2) {
          n.call(this, e2);
          for (var t2 = 0; t2 < this.data.length; t2++) e2[t2] = 255 & e2[t2];
        }
        e("../utils").inherits(i, n), i.prototype.byteAt = function(e2) {
          return this.data[this.zero + e2];
        }, i.prototype.lastIndexOfSignature = function(e2) {
          for (var t2 = e2.charCodeAt(0), r2 = e2.charCodeAt(1), n2 = e2.charCodeAt(2), i2 = e2.charCodeAt(3), s = this.length - 4; 0 <= s; --s) if (this.data[s] === t2 && this.data[s + 1] === r2 && this.data[s + 2] === n2 && this.data[s + 3] === i2) return s - this.zero;
          return -1;
        }, i.prototype.readAndCheckSignature = function(e2) {
          var t2 = e2.charCodeAt(0), r2 = e2.charCodeAt(1), n2 = e2.charCodeAt(2), i2 = e2.charCodeAt(3), s = this.readData(4);
          return t2 === s[0] && r2 === s[1] && n2 === s[2] && i2 === s[3];
        }, i.prototype.readData = function(e2) {
          if (this.checkOffset(e2), 0 === e2) return [];
          var t2 = this.data.slice(this.zero + this.index, this.zero + this.index + e2);
          return this.index += e2, t2;
        }, t.exports = i;
      }, { "../utils": 32, "./DataReader": 18 }], 18: [function(e, t, r) {
        "use strict";
        var n = e("../utils");
        function i(e2) {
          this.data = e2, this.length = e2.length, this.index = 0, this.zero = 0;
        }
        i.prototype = { checkOffset: function(e2) {
          this.checkIndex(this.index + e2);
        }, checkIndex: function(e2) {
          if (this.length < this.zero + e2 || e2 < 0) throw new Error("End of data reached (data length = " + this.length + ", asked index = " + e2 + "). Corrupted zip ?");
        }, setIndex: function(e2) {
          this.checkIndex(e2), this.index = e2;
        }, skip: function(e2) {
          this.setIndex(this.index + e2);
        }, byteAt: function() {
        }, readInt: function(e2) {
          var t2, r2 = 0;
          for (this.checkOffset(e2), t2 = this.index + e2 - 1; t2 >= this.index; t2--) r2 = (r2 << 8) + this.byteAt(t2);
          return this.index += e2, r2;
        }, readString: function(e2) {
          return n.transformTo("string", this.readData(e2));
        }, readData: function() {
        }, lastIndexOfSignature: function() {
        }, readAndCheckSignature: function() {
        }, readDate: function() {
          var e2 = this.readInt(4);
          return new Date(Date.UTC(1980 + (e2 >> 25 & 127), (e2 >> 21 & 15) - 1, e2 >> 16 & 31, e2 >> 11 & 31, e2 >> 5 & 63, (31 & e2) << 1));
        } }, t.exports = i;
      }, { "../utils": 32 }], 19: [function(e, t, r) {
        "use strict";
        var n = e("./Uint8ArrayReader");
        function i(e2) {
          n.call(this, e2);
        }
        e("../utils").inherits(i, n), i.prototype.readData = function(e2) {
          this.checkOffset(e2);
          var t2 = this.data.slice(this.zero + this.index, this.zero + this.index + e2);
          return this.index += e2, t2;
        }, t.exports = i;
      }, { "../utils": 32, "./Uint8ArrayReader": 21 }], 20: [function(e, t, r) {
        "use strict";
        var n = e("./DataReader");
        function i(e2) {
          n.call(this, e2);
        }
        e("../utils").inherits(i, n), i.prototype.byteAt = function(e2) {
          return this.data.charCodeAt(this.zero + e2);
        }, i.prototype.lastIndexOfSignature = function(e2) {
          return this.data.lastIndexOf(e2) - this.zero;
        }, i.prototype.readAndCheckSignature = function(e2) {
          return e2 === this.readData(4);
        }, i.prototype.readData = function(e2) {
          this.checkOffset(e2);
          var t2 = this.data.slice(this.zero + this.index, this.zero + this.index + e2);
          return this.index += e2, t2;
        }, t.exports = i;
      }, { "../utils": 32, "./DataReader": 18 }], 21: [function(e, t, r) {
        "use strict";
        var n = e("./ArrayReader");
        function i(e2) {
          n.call(this, e2);
        }
        e("../utils").inherits(i, n), i.prototype.readData = function(e2) {
          if (this.checkOffset(e2), 0 === e2) return new Uint8Array(0);
          var t2 = this.data.subarray(this.zero + this.index, this.zero + this.index + e2);
          return this.index += e2, t2;
        }, t.exports = i;
      }, { "../utils": 32, "./ArrayReader": 17 }], 22: [function(e, t, r) {
        "use strict";
        var n = e("../utils"), i = e("../support"), s = e("./ArrayReader"), a = e("./StringReader"), o = e("./NodeBufferReader"), h2 = e("./Uint8ArrayReader");
        t.exports = function(e2) {
          var t2 = n.getTypeOf(e2);
          return n.checkSupport(t2), "string" !== t2 || i.uint8array ? "nodebuffer" === t2 ? new o(e2) : i.uint8array ? new h2(n.transformTo("uint8array", e2)) : new s(n.transformTo("array", e2)) : new a(e2);
        };
      }, { "../support": 30, "../utils": 32, "./ArrayReader": 17, "./NodeBufferReader": 19, "./StringReader": 20, "./Uint8ArrayReader": 21 }], 23: [function(e, t, r) {
        "use strict";
        r.LOCAL_FILE_HEADER = "PK", r.CENTRAL_FILE_HEADER = "PK", r.CENTRAL_DIRECTORY_END = "PK", r.ZIP64_CENTRAL_DIRECTORY_LOCATOR = "PK\x07", r.ZIP64_CENTRAL_DIRECTORY_END = "PK", r.DATA_DESCRIPTOR = "PK\x07\b";
      }, {}], 24: [function(e, t, r) {
        "use strict";
        var n = e("./GenericWorker"), i = e("../utils");
        function s(e2) {
          n.call(this, "ConvertWorker to " + e2), this.destType = e2;
        }
        i.inherits(s, n), s.prototype.processChunk = function(e2) {
          this.push({ data: i.transformTo(this.destType, e2.data), meta: e2.meta });
        }, t.exports = s;
      }, { "../utils": 32, "./GenericWorker": 28 }], 25: [function(e, t, r) {
        "use strict";
        var n = e("./GenericWorker"), i = e("../crc32");
        function s() {
          n.call(this, "Crc32Probe"), this.withStreamInfo("crc32", 0);
        }
        e("../utils").inherits(s, n), s.prototype.processChunk = function(e2) {
          this.streamInfo.crc32 = i(e2.data, this.streamInfo.crc32 || 0), this.push(e2);
        }, t.exports = s;
      }, { "../crc32": 4, "../utils": 32, "./GenericWorker": 28 }], 26: [function(e, t, r) {
        "use strict";
        var n = e("../utils"), i = e("./GenericWorker");
        function s(e2) {
          i.call(this, "DataLengthProbe for " + e2), this.propName = e2, this.withStreamInfo(e2, 0);
        }
        n.inherits(s, i), s.prototype.processChunk = function(e2) {
          if (e2) {
            var t2 = this.streamInfo[this.propName] || 0;
            this.streamInfo[this.propName] = t2 + e2.data.length;
          }
          i.prototype.processChunk.call(this, e2);
        }, t.exports = s;
      }, { "../utils": 32, "./GenericWorker": 28 }], 27: [function(e, t, r) {
        "use strict";
        var n = e("../utils"), i = e("./GenericWorker");
        function s(e2) {
          i.call(this, "DataWorker");
          var t2 = this;
          this.dataIsReady = false, this.index = 0, this.max = 0, this.data = null, this.type = "", this._tickScheduled = false, e2.then(function(e3) {
            t2.dataIsReady = true, t2.data = e3, t2.max = e3 && e3.length || 0, t2.type = n.getTypeOf(e3), t2.isPaused || t2._tickAndRepeat();
          }, function(e3) {
            t2.error(e3);
          });
        }
        n.inherits(s, i), s.prototype.cleanUp = function() {
          i.prototype.cleanUp.call(this), this.data = null;
        }, s.prototype.resume = function() {
          return !!i.prototype.resume.call(this) && (!this._tickScheduled && this.dataIsReady && (this._tickScheduled = true, n.delay(this._tickAndRepeat, [], this)), true);
        }, s.prototype._tickAndRepeat = function() {
          this._tickScheduled = false, this.isPaused || this.isFinished || (this._tick(), this.isFinished || (n.delay(this._tickAndRepeat, [], this), this._tickScheduled = true));
        }, s.prototype._tick = function() {
          if (this.isPaused || this.isFinished) return false;
          var e2 = null, t2 = Math.min(this.max, this.index + 16384);
          if (this.index >= this.max) return this.end();
          switch (this.type) {
            case "string":
              e2 = this.data.substring(this.index, t2);
              break;
            case "uint8array":
              e2 = this.data.subarray(this.index, t2);
              break;
            case "array":
            case "nodebuffer":
              e2 = this.data.slice(this.index, t2);
          }
          return this.index = t2, this.push({ data: e2, meta: { percent: this.max ? this.index / this.max * 100 : 0 } });
        }, t.exports = s;
      }, { "../utils": 32, "./GenericWorker": 28 }], 28: [function(e, t, r) {
        "use strict";
        function n(e2) {
          this.name = e2 || "default", this.streamInfo = {}, this.generatedError = null, this.extraStreamInfo = {}, this.isPaused = true, this.isFinished = false, this.isLocked = false, this._listeners = { data: [], end: [], error: [] }, this.previous = null;
        }
        n.prototype = { push: function(e2) {
          this.emit("data", e2);
        }, end: function() {
          if (this.isFinished) return false;
          this.flush();
          try {
            this.emit("end"), this.cleanUp(), this.isFinished = true;
          } catch (e2) {
            this.emit("error", e2);
          }
          return true;
        }, error: function(e2) {
          return !this.isFinished && (this.isPaused ? this.generatedError = e2 : (this.isFinished = true, this.emit("error", e2), this.previous && this.previous.error(e2), this.cleanUp()), true);
        }, on: function(e2, t2) {
          return this._listeners[e2].push(t2), this;
        }, cleanUp: function() {
          this.streamInfo = this.generatedError = this.extraStreamInfo = null, this._listeners = [];
        }, emit: function(e2, t2) {
          if (this._listeners[e2]) for (var r2 = 0; r2 < this._listeners[e2].length; r2++) this._listeners[e2][r2].call(this, t2);
        }, pipe: function(e2) {
          return e2.registerPrevious(this);
        }, registerPrevious: function(e2) {
          if (this.isLocked) throw new Error("The stream '" + this + "' has already been used.");
          this.streamInfo = e2.streamInfo, this.mergeStreamInfo(), this.previous = e2;
          var t2 = this;
          return e2.on("data", function(e3) {
            t2.processChunk(e3);
          }), e2.on("end", function() {
            t2.end();
          }), e2.on("error", function(e3) {
            t2.error(e3);
          }), this;
        }, pause: function() {
          return !this.isPaused && !this.isFinished && (this.isPaused = true, this.previous && this.previous.pause(), true);
        }, resume: function() {
          if (!this.isPaused || this.isFinished) return false;
          var e2 = this.isPaused = false;
          return this.generatedError && (this.error(this.generatedError), e2 = true), this.previous && this.previous.resume(), !e2;
        }, flush: function() {
        }, processChunk: function(e2) {
          this.push(e2);
        }, withStreamInfo: function(e2, t2) {
          return this.extraStreamInfo[e2] = t2, this.mergeStreamInfo(), this;
        }, mergeStreamInfo: function() {
          for (var e2 in this.extraStreamInfo) Object.prototype.hasOwnProperty.call(this.extraStreamInfo, e2) && (this.streamInfo[e2] = this.extraStreamInfo[e2]);
        }, lock: function() {
          if (this.isLocked) throw new Error("The stream '" + this + "' has already been used.");
          this.isLocked = true, this.previous && this.previous.lock();
        }, toString: function() {
          var e2 = "Worker " + this.name;
          return this.previous ? this.previous + " -> " + e2 : e2;
        } }, t.exports = n;
      }, {}], 29: [function(e, t, r) {
        "use strict";
        var h2 = e("../utils"), i = e("./ConvertWorker"), s = e("./GenericWorker"), u = e("../base64"), n = e("../support"), a = e("../external"), o = null;
        if (n.nodestream) try {
          o = e("../nodejs/NodejsStreamOutputAdapter");
        } catch (e2) {
        }
        function l(e2, o2) {
          return new a.Promise(function(t2, r2) {
            var n2 = [], i2 = e2._internalType, s2 = e2._outputType, a2 = e2._mimeType;
            e2.on("data", function(e3, t3) {
              n2.push(e3), o2 && o2(t3);
            }).on("error", function(e3) {
              n2 = [], r2(e3);
            }).on("end", function() {
              try {
                var e3 = function(e4, t3, r3) {
                  switch (e4) {
                    case "blob":
                      return h2.newBlob(h2.transformTo("arraybuffer", t3), r3);
                    case "base64":
                      return u.encode(t3);
                    default:
                      return h2.transformTo(e4, t3);
                  }
                }(s2, function(e4, t3) {
                  var r3, n3 = 0, i3 = null, s3 = 0;
                  for (r3 = 0; r3 < t3.length; r3++) s3 += t3[r3].length;
                  switch (e4) {
                    case "string":
                      return t3.join("");
                    case "array":
                      return Array.prototype.concat.apply([], t3);
                    case "uint8array":
                      for (i3 = new Uint8Array(s3), r3 = 0; r3 < t3.length; r3++) i3.set(t3[r3], n3), n3 += t3[r3].length;
                      return i3;
                    case "nodebuffer":
                      return Buffer.concat(t3);
                    default:
                      throw new Error("concat : unsupported type '" + e4 + "'");
                  }
                }(i2, n2), a2);
                t2(e3);
              } catch (e4) {
                r2(e4);
              }
              n2 = [];
            }).resume();
          });
        }
        function f(e2, t2, r2) {
          var n2 = t2;
          switch (t2) {
            case "blob":
            case "arraybuffer":
              n2 = "uint8array";
              break;
            case "base64":
              n2 = "string";
          }
          try {
            this._internalType = n2, this._outputType = t2, this._mimeType = r2, h2.checkSupport(n2), this._worker = e2.pipe(new i(n2)), e2.lock();
          } catch (e3) {
            this._worker = new s("error"), this._worker.error(e3);
          }
        }
        f.prototype = { accumulate: function(e2) {
          return l(this, e2);
        }, on: function(e2, t2) {
          var r2 = this;
          return "data" === e2 ? this._worker.on(e2, function(e3) {
            t2.call(r2, e3.data, e3.meta);
          }) : this._worker.on(e2, function() {
            h2.delay(t2, arguments, r2);
          }), this;
        }, resume: function() {
          return h2.delay(this._worker.resume, [], this._worker), this;
        }, pause: function() {
          return this._worker.pause(), this;
        }, toNodejsStream: function(e2) {
          if (h2.checkSupport("nodestream"), "nodebuffer" !== this._outputType) throw new Error(this._outputType + " is not supported by this method");
          return new o(this, { objectMode: "nodebuffer" !== this._outputType }, e2);
        } }, t.exports = f;
      }, { "../base64": 1, "../external": 6, "../nodejs/NodejsStreamOutputAdapter": 13, "../support": 30, "../utils": 32, "./ConvertWorker": 24, "./GenericWorker": 28 }], 30: [function(e, t, r) {
        "use strict";
        if (r.base64 = true, r.array = true, r.string = true, r.arraybuffer = "undefined" != typeof ArrayBuffer && "undefined" != typeof Uint8Array, r.nodebuffer = "undefined" != typeof Buffer, r.uint8array = "undefined" != typeof Uint8Array, "undefined" == typeof ArrayBuffer) r.blob = false;
        else {
          var n = new ArrayBuffer(0);
          try {
            r.blob = 0 === new Blob([n], { type: "application/zip" }).size;
          } catch (e2) {
            try {
              var i = new (self.BlobBuilder || self.WebKitBlobBuilder || self.MozBlobBuilder || self.MSBlobBuilder)();
              i.append(n), r.blob = 0 === i.getBlob("application/zip").size;
            } catch (e3) {
              r.blob = false;
            }
          }
        }
        try {
          r.nodestream = !!e("readable-stream").Readable;
        } catch (e2) {
          r.nodestream = false;
        }
      }, { "readable-stream": 16 }], 31: [function(e, t, s) {
        "use strict";
        for (var o = e("./utils"), h2 = e("./support"), r = e("./nodejsUtils"), n = e("./stream/GenericWorker"), u = new Array(256), i = 0; i < 256; i++) u[i] = 252 <= i ? 6 : 248 <= i ? 5 : 240 <= i ? 4 : 224 <= i ? 3 : 192 <= i ? 2 : 1;
        u[254] = u[254] = 1;
        function a() {
          n.call(this, "utf-8 decode"), this.leftOver = null;
        }
        function l() {
          n.call(this, "utf-8 encode");
        }
        s.utf8encode = function(e2) {
          return h2.nodebuffer ? r.newBufferFrom(e2, "utf-8") : function(e3) {
            var t2, r2, n2, i2, s2, a2 = e3.length, o2 = 0;
            for (i2 = 0; i2 < a2; i2++) 55296 == (64512 & (r2 = e3.charCodeAt(i2))) && i2 + 1 < a2 && 56320 == (64512 & (n2 = e3.charCodeAt(i2 + 1))) && (r2 = 65536 + (r2 - 55296 << 10) + (n2 - 56320), i2++), o2 += r2 < 128 ? 1 : r2 < 2048 ? 2 : r2 < 65536 ? 3 : 4;
            for (t2 = h2.uint8array ? new Uint8Array(o2) : new Array(o2), i2 = s2 = 0; s2 < o2; i2++) 55296 == (64512 & (r2 = e3.charCodeAt(i2))) && i2 + 1 < a2 && 56320 == (64512 & (n2 = e3.charCodeAt(i2 + 1))) && (r2 = 65536 + (r2 - 55296 << 10) + (n2 - 56320), i2++), r2 < 128 ? t2[s2++] = r2 : (r2 < 2048 ? t2[s2++] = 192 | r2 >>> 6 : (r2 < 65536 ? t2[s2++] = 224 | r2 >>> 12 : (t2[s2++] = 240 | r2 >>> 18, t2[s2++] = 128 | r2 >>> 12 & 63), t2[s2++] = 128 | r2 >>> 6 & 63), t2[s2++] = 128 | 63 & r2);
            return t2;
          }(e2);
        }, s.utf8decode = function(e2) {
          return h2.nodebuffer ? o.transformTo("nodebuffer", e2).toString("utf-8") : function(e3) {
            var t2, r2, n2, i2, s2 = e3.length, a2 = new Array(2 * s2);
            for (t2 = r2 = 0; t2 < s2; ) if ((n2 = e3[t2++]) < 128) a2[r2++] = n2;
            else if (4 < (i2 = u[n2])) a2[r2++] = 65533, t2 += i2 - 1;
            else {
              for (n2 &= 2 === i2 ? 31 : 3 === i2 ? 15 : 7; 1 < i2 && t2 < s2; ) n2 = n2 << 6 | 63 & e3[t2++], i2--;
              1 < i2 ? a2[r2++] = 65533 : n2 < 65536 ? a2[r2++] = n2 : (n2 -= 65536, a2[r2++] = 55296 | n2 >> 10 & 1023, a2[r2++] = 56320 | 1023 & n2);
            }
            return a2.length !== r2 && (a2.subarray ? a2 = a2.subarray(0, r2) : a2.length = r2), o.applyFromCharCode(a2);
          }(e2 = o.transformTo(h2.uint8array ? "uint8array" : "array", e2));
        }, o.inherits(a, n), a.prototype.processChunk = function(e2) {
          var t2 = o.transformTo(h2.uint8array ? "uint8array" : "array", e2.data);
          if (this.leftOver && this.leftOver.length) {
            if (h2.uint8array) {
              var r2 = t2;
              (t2 = new Uint8Array(r2.length + this.leftOver.length)).set(this.leftOver, 0), t2.set(r2, this.leftOver.length);
            } else t2 = this.leftOver.concat(t2);
            this.leftOver = null;
          }
          var n2 = function(e3, t3) {
            var r3;
            for ((t3 = t3 || e3.length) > e3.length && (t3 = e3.length), r3 = t3 - 1; 0 <= r3 && 128 == (192 & e3[r3]); ) r3--;
            return r3 < 0 ? t3 : 0 === r3 ? t3 : r3 + u[e3[r3]] > t3 ? r3 : t3;
          }(t2), i2 = t2;
          n2 !== t2.length && (h2.uint8array ? (i2 = t2.subarray(0, n2), this.leftOver = t2.subarray(n2, t2.length)) : (i2 = t2.slice(0, n2), this.leftOver = t2.slice(n2, t2.length))), this.push({ data: s.utf8decode(i2), meta: e2.meta });
        }, a.prototype.flush = function() {
          this.leftOver && this.leftOver.length && (this.push({ data: s.utf8decode(this.leftOver), meta: {} }), this.leftOver = null);
        }, s.Utf8DecodeWorker = a, o.inherits(l, n), l.prototype.processChunk = function(e2) {
          this.push({ data: s.utf8encode(e2.data), meta: e2.meta });
        }, s.Utf8EncodeWorker = l;
      }, { "./nodejsUtils": 14, "./stream/GenericWorker": 28, "./support": 30, "./utils": 32 }], 32: [function(e, t, a) {
        "use strict";
        var o = e("./support"), h2 = e("./base64"), r = e("./nodejsUtils"), u = e("./external");
        function n(e2) {
          return e2;
        }
        function l(e2, t2) {
          for (var r2 = 0; r2 < e2.length; ++r2) t2[r2] = 255 & e2.charCodeAt(r2);
          return t2;
        }
        e("setimmediate"), a.newBlob = function(t2, r2) {
          a.checkSupport("blob");
          try {
            return new Blob([t2], { type: r2 });
          } catch (e2) {
            try {
              var n2 = new (self.BlobBuilder || self.WebKitBlobBuilder || self.MozBlobBuilder || self.MSBlobBuilder)();
              return n2.append(t2), n2.getBlob(r2);
            } catch (e3) {
              throw new Error("Bug : can't construct the Blob.");
            }
          }
        };
        var i = { stringifyByChunk: function(e2, t2, r2) {
          var n2 = [], i2 = 0, s2 = e2.length;
          if (s2 <= r2) return String.fromCharCode.apply(null, e2);
          for (; i2 < s2; ) "array" === t2 || "nodebuffer" === t2 ? n2.push(String.fromCharCode.apply(null, e2.slice(i2, Math.min(i2 + r2, s2)))) : n2.push(String.fromCharCode.apply(null, e2.subarray(i2, Math.min(i2 + r2, s2)))), i2 += r2;
          return n2.join("");
        }, stringifyByChar: function(e2) {
          for (var t2 = "", r2 = 0; r2 < e2.length; r2++) t2 += String.fromCharCode(e2[r2]);
          return t2;
        }, applyCanBeUsed: { uint8array: function() {
          try {
            return o.uint8array && 1 === String.fromCharCode.apply(null, new Uint8Array(1)).length;
          } catch (e2) {
            return false;
          }
        }(), nodebuffer: function() {
          try {
            return o.nodebuffer && 1 === String.fromCharCode.apply(null, r.allocBuffer(1)).length;
          } catch (e2) {
            return false;
          }
        }() } };
        function s(e2) {
          var t2 = 65536, r2 = a.getTypeOf(e2), n2 = true;
          if ("uint8array" === r2 ? n2 = i.applyCanBeUsed.uint8array : "nodebuffer" === r2 && (n2 = i.applyCanBeUsed.nodebuffer), n2) for (; 1 < t2; ) try {
            return i.stringifyByChunk(e2, r2, t2);
          } catch (e3) {
            t2 = Math.floor(t2 / 2);
          }
          return i.stringifyByChar(e2);
        }
        function f(e2, t2) {
          for (var r2 = 0; r2 < e2.length; r2++) t2[r2] = e2[r2];
          return t2;
        }
        a.applyFromCharCode = s;
        var c = {};
        c.string = { string: n, array: function(e2) {
          return l(e2, new Array(e2.length));
        }, arraybuffer: function(e2) {
          return c.string.uint8array(e2).buffer;
        }, uint8array: function(e2) {
          return l(e2, new Uint8Array(e2.length));
        }, nodebuffer: function(e2) {
          return l(e2, r.allocBuffer(e2.length));
        } }, c.array = { string: s, array: n, arraybuffer: function(e2) {
          return new Uint8Array(e2).buffer;
        }, uint8array: function(e2) {
          return new Uint8Array(e2);
        }, nodebuffer: function(e2) {
          return r.newBufferFrom(e2);
        } }, c.arraybuffer = { string: function(e2) {
          return s(new Uint8Array(e2));
        }, array: function(e2) {
          return f(new Uint8Array(e2), new Array(e2.byteLength));
        }, arraybuffer: n, uint8array: function(e2) {
          return new Uint8Array(e2);
        }, nodebuffer: function(e2) {
          return r.newBufferFrom(new Uint8Array(e2));
        } }, c.uint8array = { string: s, array: function(e2) {
          return f(e2, new Array(e2.length));
        }, arraybuffer: function(e2) {
          return e2.buffer;
        }, uint8array: n, nodebuffer: function(e2) {
          return r.newBufferFrom(e2);
        } }, c.nodebuffer = { string: s, array: function(e2) {
          return f(e2, new Array(e2.length));
        }, arraybuffer: function(e2) {
          return c.nodebuffer.uint8array(e2).buffer;
        }, uint8array: function(e2) {
          return f(e2, new Uint8Array(e2.length));
        }, nodebuffer: n }, a.transformTo = function(e2, t2) {
          if (t2 = t2 || "", !e2) return t2;
          a.checkSupport(e2);
          var r2 = a.getTypeOf(t2);
          return c[r2][e2](t2);
        }, a.resolve = function(e2) {
          for (var t2 = e2.split("/"), r2 = [], n2 = 0; n2 < t2.length; n2++) {
            var i2 = t2[n2];
            "." === i2 || "" === i2 && 0 !== n2 && n2 !== t2.length - 1 || (".." === i2 ? r2.pop() : r2.push(i2));
          }
          return r2.join("/");
        }, a.getTypeOf = function(e2) {
          if ("string" == typeof e2) return "string";
          var t2 = Object.prototype.toString.call(e2);
          return "[object Array]" === t2 ? "array" : o.nodebuffer && r.isBuffer(e2) ? "nodebuffer" : o.uint8array && "[object Uint8Array]" === t2 ? "uint8array" : o.arraybuffer && "[object ArrayBuffer]" === t2 ? "arraybuffer" : void 0;
        }, a.checkSupport = function(e2) {
          if (!o[e2.toLowerCase()]) throw new Error(e2 + " is not supported by this platform");
        }, a.MAX_VALUE_16BITS = 65535, a.MAX_VALUE_32BITS = -1, a.pretty = function(e2) {
          var t2, r2, n2 = "";
          for (r2 = 0; r2 < (e2 || "").length; r2++) n2 += "\\x" + ((t2 = e2.charCodeAt(r2)) < 16 ? "0" : "") + t2.toString(16).toUpperCase();
          return n2;
        }, a.delay = function(e2, t2, r2) {
          setImmediate(function() {
            e2.apply(r2 || null, t2 || []);
          });
        }, a.inherits = function(e2, t2) {
          function r2() {
          }
          r2.prototype = t2.prototype, e2.prototype = new r2();
        }, a.extend = function() {
          var e2, t2, r2 = {};
          for (e2 = 0; e2 < arguments.length; e2++) for (t2 in arguments[e2]) Object.prototype.hasOwnProperty.call(arguments[e2], t2) && void 0 === r2[t2] && (r2[t2] = arguments[e2][t2]);
          return r2;
        }, a.prepareContent = function(r2, e2, n2, i2, s2) {
          return u.Promise.resolve(e2).then(function(n3) {
            return o.blob && (n3 instanceof Blob || -1 !== ["[object File]", "[object Blob]"].indexOf(Object.prototype.toString.call(n3))) ? void 0 !== Blob.prototype.arrayBuffer ? n3.arrayBuffer() : "undefined" != typeof FileReader ? new u.Promise(function(t2, r3) {
              var e3 = new FileReader();
              e3.onload = function(e4) {
                t2(e4.target.result);
              }, e3.onerror = function(e4) {
                r3(e4.target.error);
              }, e3.readAsArrayBuffer(n3);
            }) : u.Promise.reject(new Error(r2 + " is a Blob, but we have no way of reading it.")) : n3;
          }).then(function(e3) {
            var t2 = a.getTypeOf(e3);
            return t2 ? ("arraybuffer" === t2 ? e3 = a.transformTo("uint8array", e3) : "string" === t2 && (s2 ? e3 = h2.decode(e3) : n2 && true !== i2 && (e3 = function(e4) {
              return l(e4, o.uint8array ? new Uint8Array(e4.length) : new Array(e4.length));
            }(e3))), e3) : u.Promise.reject(new Error("Can't read the data of '" + r2 + "'. Is it in a supported JavaScript type (String, Blob, ArrayBuffer, etc) ?"));
          });
        };
      }, { "./base64": 1, "./external": 6, "./nodejsUtils": 14, "./support": 30, setimmediate: 54 }], 33: [function(e, t, r) {
        "use strict";
        var n = e("./reader/readerFor"), i = e("./utils"), s = e("./signature"), a = e("./zipEntry"), o = e("./support");
        function h2(e2) {
          this.files = [], this.loadOptions = e2;
        }
        h2.prototype = { checkSignature: function(e2) {
          if (!this.reader.readAndCheckSignature(e2)) {
            this.reader.index -= 4;
            var t2 = this.reader.readString(4);
            throw new Error("Corrupted zip or bug: unexpected signature (" + i.pretty(t2) + ", expected " + i.pretty(e2) + ")");
          }
        }, isSignature: function(e2, t2) {
          var r2 = this.reader.index;
          this.reader.setIndex(e2);
          var n2 = this.reader.readString(4) === t2;
          return this.reader.setIndex(r2), n2;
        }, readBlockEndOfCentral: function() {
          this.diskNumber = this.reader.readInt(2), this.diskWithCentralDirStart = this.reader.readInt(2), this.centralDirRecordsOnThisDisk = this.reader.readInt(2), this.centralDirRecords = this.reader.readInt(2), this.centralDirSize = this.reader.readInt(4), this.centralDirOffset = this.reader.readInt(4), this.zipCommentLength = this.reader.readInt(2);
          var e2 = this.reader.readData(this.zipCommentLength), t2 = o.uint8array ? "uint8array" : "array", r2 = i.transformTo(t2, e2);
          this.zipComment = this.loadOptions.decodeFileName(r2);
        }, readBlockZip64EndOfCentral: function() {
          this.zip64EndOfCentralSize = this.reader.readInt(8), this.reader.skip(4), this.diskNumber = this.reader.readInt(4), this.diskWithCentralDirStart = this.reader.readInt(4), this.centralDirRecordsOnThisDisk = this.reader.readInt(8), this.centralDirRecords = this.reader.readInt(8), this.centralDirSize = this.reader.readInt(8), this.centralDirOffset = this.reader.readInt(8), this.zip64ExtensibleData = {};
          for (var e2, t2, r2, n2 = this.zip64EndOfCentralSize - 44; 0 < n2; ) e2 = this.reader.readInt(2), t2 = this.reader.readInt(4), r2 = this.reader.readData(t2), this.zip64ExtensibleData[e2] = { id: e2, length: t2, value: r2 };
        }, readBlockZip64EndOfCentralLocator: function() {
          if (this.diskWithZip64CentralDirStart = this.reader.readInt(4), this.relativeOffsetEndOfZip64CentralDir = this.reader.readInt(8), this.disksCount = this.reader.readInt(4), 1 < this.disksCount) throw new Error("Multi-volumes zip are not supported");
        }, readLocalFiles: function() {
          var e2, t2;
          for (e2 = 0; e2 < this.files.length; e2++) t2 = this.files[e2], this.reader.setIndex(t2.localHeaderOffset), this.checkSignature(s.LOCAL_FILE_HEADER), t2.readLocalPart(this.reader), t2.handleUTF8(), t2.processAttributes();
        }, readCentralDir: function() {
          var e2;
          for (this.reader.setIndex(this.centralDirOffset); this.reader.readAndCheckSignature(s.CENTRAL_FILE_HEADER); ) (e2 = new a({ zip64: this.zip64 }, this.loadOptions)).readCentralPart(this.reader), this.files.push(e2);
          if (this.centralDirRecords !== this.files.length && 0 !== this.centralDirRecords && 0 === this.files.length) throw new Error("Corrupted zip or bug: expected " + this.centralDirRecords + " records in central dir, got " + this.files.length);
        }, readEndOfCentral: function() {
          var e2 = this.reader.lastIndexOfSignature(s.CENTRAL_DIRECTORY_END);
          if (e2 < 0) throw !this.isSignature(0, s.LOCAL_FILE_HEADER) ? new Error("Can't find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/documentation/howto/read_zip.html") : new Error("Corrupted zip: can't find end of central directory");
          this.reader.setIndex(e2);
          var t2 = e2;
          if (this.checkSignature(s.CENTRAL_DIRECTORY_END), this.readBlockEndOfCentral(), this.diskNumber === i.MAX_VALUE_16BITS || this.diskWithCentralDirStart === i.MAX_VALUE_16BITS || this.centralDirRecordsOnThisDisk === i.MAX_VALUE_16BITS || this.centralDirRecords === i.MAX_VALUE_16BITS || this.centralDirSize === i.MAX_VALUE_32BITS || this.centralDirOffset === i.MAX_VALUE_32BITS) {
            if (this.zip64 = true, (e2 = this.reader.lastIndexOfSignature(s.ZIP64_CENTRAL_DIRECTORY_LOCATOR)) < 0) throw new Error("Corrupted zip: can't find the ZIP64 end of central directory locator");
            if (this.reader.setIndex(e2), this.checkSignature(s.ZIP64_CENTRAL_DIRECTORY_LOCATOR), this.readBlockZip64EndOfCentralLocator(), !this.isSignature(this.relativeOffsetEndOfZip64CentralDir, s.ZIP64_CENTRAL_DIRECTORY_END) && (this.relativeOffsetEndOfZip64CentralDir = this.reader.lastIndexOfSignature(s.ZIP64_CENTRAL_DIRECTORY_END), this.relativeOffsetEndOfZip64CentralDir < 0)) throw new Error("Corrupted zip: can't find the ZIP64 end of central directory");
            this.reader.setIndex(this.relativeOffsetEndOfZip64CentralDir), this.checkSignature(s.ZIP64_CENTRAL_DIRECTORY_END), this.readBlockZip64EndOfCentral();
          }
          var r2 = this.centralDirOffset + this.centralDirSize;
          this.zip64 && (r2 += 20, r2 += 12 + this.zip64EndOfCentralSize);
          var n2 = t2 - r2;
          if (0 < n2) this.isSignature(t2, s.CENTRAL_FILE_HEADER) || (this.reader.zero = n2);
          else if (n2 < 0) throw new Error("Corrupted zip: missing " + Math.abs(n2) + " bytes.");
        }, prepareReader: function(e2) {
          this.reader = n(e2);
        }, load: function(e2) {
          this.prepareReader(e2), this.readEndOfCentral(), this.readCentralDir(), this.readLocalFiles();
        } }, t.exports = h2;
      }, { "./reader/readerFor": 22, "./signature": 23, "./support": 30, "./utils": 32, "./zipEntry": 34 }], 34: [function(e, t, r) {
        "use strict";
        var n = e("./reader/readerFor"), s = e("./utils"), i = e("./compressedObject"), a = e("./crc32"), o = e("./utf8"), h2 = e("./compressions"), u = e("./support");
        function l(e2, t2) {
          this.options = e2, this.loadOptions = t2;
        }
        l.prototype = { isEncrypted: function() {
          return 1 == (1 & this.bitFlag);
        }, useUTF8: function() {
          return 2048 == (2048 & this.bitFlag);
        }, readLocalPart: function(e2) {
          var t2, r2;
          if (e2.skip(22), this.fileNameLength = e2.readInt(2), r2 = e2.readInt(2), this.fileName = e2.readData(this.fileNameLength), e2.skip(r2), -1 === this.compressedSize || -1 === this.uncompressedSize) throw new Error("Bug or corrupted zip : didn't get enough information from the central directory (compressedSize === -1 || uncompressedSize === -1)");
          if (null === (t2 = function(e3) {
            for (var t3 in h2) if (Object.prototype.hasOwnProperty.call(h2, t3) && h2[t3].magic === e3) return h2[t3];
            return null;
          }(this.compressionMethod))) throw new Error("Corrupted zip : compression " + s.pretty(this.compressionMethod) + " unknown (inner file : " + s.transformTo("string", this.fileName) + ")");
          this.decompressed = new i(this.compressedSize, this.uncompressedSize, this.crc32, t2, e2.readData(this.compressedSize));
        }, readCentralPart: function(e2) {
          this.versionMadeBy = e2.readInt(2), e2.skip(2), this.bitFlag = e2.readInt(2), this.compressionMethod = e2.readString(2), this.date = e2.readDate(), this.crc32 = e2.readInt(4), this.compressedSize = e2.readInt(4), this.uncompressedSize = e2.readInt(4);
          var t2 = e2.readInt(2);
          if (this.extraFieldsLength = e2.readInt(2), this.fileCommentLength = e2.readInt(2), this.diskNumberStart = e2.readInt(2), this.internalFileAttributes = e2.readInt(2), this.externalFileAttributes = e2.readInt(4), this.localHeaderOffset = e2.readInt(4), this.isEncrypted()) throw new Error("Encrypted zip are not supported");
          e2.skip(t2), this.readExtraFields(e2), this.parseZIP64ExtraField(e2), this.fileComment = e2.readData(this.fileCommentLength);
        }, processAttributes: function() {
          this.unixPermissions = null, this.dosPermissions = null;
          var e2 = this.versionMadeBy >> 8;
          this.dir = !!(16 & this.externalFileAttributes), 0 == e2 && (this.dosPermissions = 63 & this.externalFileAttributes), 3 == e2 && (this.unixPermissions = this.externalFileAttributes >> 16 & 65535), this.dir || "/" !== this.fileNameStr.slice(-1) || (this.dir = true);
        }, parseZIP64ExtraField: function() {
          if (this.extraFields[1]) {
            var e2 = n(this.extraFields[1].value);
            this.uncompressedSize === s.MAX_VALUE_32BITS && (this.uncompressedSize = e2.readInt(8)), this.compressedSize === s.MAX_VALUE_32BITS && (this.compressedSize = e2.readInt(8)), this.localHeaderOffset === s.MAX_VALUE_32BITS && (this.localHeaderOffset = e2.readInt(8)), this.diskNumberStart === s.MAX_VALUE_32BITS && (this.diskNumberStart = e2.readInt(4));
          }
        }, readExtraFields: function(e2) {
          var t2, r2, n2, i2 = e2.index + this.extraFieldsLength;
          for (this.extraFields || (this.extraFields = {}); e2.index + 4 < i2; ) t2 = e2.readInt(2), r2 = e2.readInt(2), n2 = e2.readData(r2), this.extraFields[t2] = { id: t2, length: r2, value: n2 };
          e2.setIndex(i2);
        }, handleUTF8: function() {
          var e2 = u.uint8array ? "uint8array" : "array";
          if (this.useUTF8()) this.fileNameStr = o.utf8decode(this.fileName), this.fileCommentStr = o.utf8decode(this.fileComment);
          else {
            var t2 = this.findExtraFieldUnicodePath();
            if (null !== t2) this.fileNameStr = t2;
            else {
              var r2 = s.transformTo(e2, this.fileName);
              this.fileNameStr = this.loadOptions.decodeFileName(r2);
            }
            var n2 = this.findExtraFieldUnicodeComment();
            if (null !== n2) this.fileCommentStr = n2;
            else {
              var i2 = s.transformTo(e2, this.fileComment);
              this.fileCommentStr = this.loadOptions.decodeFileName(i2);
            }
          }
        }, findExtraFieldUnicodePath: function() {
          var e2 = this.extraFields[28789];
          if (e2) {
            var t2 = n(e2.value);
            return 1 !== t2.readInt(1) ? null : a(this.fileName) !== t2.readInt(4) ? null : o.utf8decode(t2.readData(e2.length - 5));
          }
          return null;
        }, findExtraFieldUnicodeComment: function() {
          var e2 = this.extraFields[25461];
          if (e2) {
            var t2 = n(e2.value);
            return 1 !== t2.readInt(1) ? null : a(this.fileComment) !== t2.readInt(4) ? null : o.utf8decode(t2.readData(e2.length - 5));
          }
          return null;
        } }, t.exports = l;
      }, { "./compressedObject": 2, "./compressions": 3, "./crc32": 4, "./reader/readerFor": 22, "./support": 30, "./utf8": 31, "./utils": 32 }], 35: [function(e, t, r) {
        "use strict";
        function n(e2, t2, r2) {
          this.name = e2, this.dir = r2.dir, this.date = r2.date, this.comment = r2.comment, this.unixPermissions = r2.unixPermissions, this.dosPermissions = r2.dosPermissions, this._data = t2, this._dataBinary = r2.binary, this.options = { compression: r2.compression, compressionOptions: r2.compressionOptions };
        }
        var s = e("./stream/StreamHelper"), i = e("./stream/DataWorker"), a = e("./utf8"), o = e("./compressedObject"), h2 = e("./stream/GenericWorker");
        n.prototype = { internalStream: function(e2) {
          var t2 = null, r2 = "string";
          try {
            if (!e2) throw new Error("No output type specified.");
            var n2 = "string" === (r2 = e2.toLowerCase()) || "text" === r2;
            "binarystring" !== r2 && "text" !== r2 || (r2 = "string"), t2 = this._decompressWorker();
            var i2 = !this._dataBinary;
            i2 && !n2 && (t2 = t2.pipe(new a.Utf8EncodeWorker())), !i2 && n2 && (t2 = t2.pipe(new a.Utf8DecodeWorker()));
          } catch (e3) {
            (t2 = new h2("error")).error(e3);
          }
          return new s(t2, r2, "");
        }, async: function(e2, t2) {
          return this.internalStream(e2).accumulate(t2);
        }, nodeStream: function(e2, t2) {
          return this.internalStream(e2 || "nodebuffer").toNodejsStream(t2);
        }, _compressWorker: function(e2, t2) {
          if (this._data instanceof o && this._data.compression.magic === e2.magic) return this._data.getCompressedWorker();
          var r2 = this._decompressWorker();
          return this._dataBinary || (r2 = r2.pipe(new a.Utf8EncodeWorker())), o.createWorkerFrom(r2, e2, t2);
        }, _decompressWorker: function() {
          return this._data instanceof o ? this._data.getContentWorker() : this._data instanceof h2 ? this._data : new i(this._data);
        } };
        for (var u = ["asText", "asBinary", "asNodeBuffer", "asUint8Array", "asArrayBuffer"], l = function() {
          throw new Error("This method has been removed in JSZip 3.0, please check the upgrade guide.");
        }, f = 0; f < u.length; f++) n.prototype[u[f]] = l;
        t.exports = n;
      }, { "./compressedObject": 2, "./stream/DataWorker": 27, "./stream/GenericWorker": 28, "./stream/StreamHelper": 29, "./utf8": 31 }], 36: [function(e, l, t) {
        (function(t2) {
          "use strict";
          var r, n, e2 = t2.MutationObserver || t2.WebKitMutationObserver;
          if (e2) {
            var i = 0, s = new e2(u), a = t2.document.createTextNode("");
            s.observe(a, { characterData: true }), r = function() {
              a.data = i = ++i % 2;
            };
          } else if (t2.setImmediate || void 0 === t2.MessageChannel) r = "document" in t2 && "onreadystatechange" in t2.document.createElement("script") ? function() {
            var e3 = t2.document.createElement("script");
            e3.onreadystatechange = function() {
              u(), e3.onreadystatechange = null, e3.parentNode.removeChild(e3), e3 = null;
            }, t2.document.documentElement.appendChild(e3);
          } : function() {
            setTimeout(u, 0);
          };
          else {
            var o = new t2.MessageChannel();
            o.port1.onmessage = u, r = function() {
              o.port2.postMessage(0);
            };
          }
          var h2 = [];
          function u() {
            var e3, t3;
            n = true;
            for (var r2 = h2.length; r2; ) {
              for (t3 = h2, h2 = [], e3 = -1; ++e3 < r2; ) t3[e3]();
              r2 = h2.length;
            }
            n = false;
          }
          l.exports = function(e3) {
            1 !== h2.push(e3) || n || r();
          };
        }).call(this, "undefined" != typeof global ? global : "undefined" != typeof self ? self : "undefined" != typeof window ? window : {});
      }, {}], 37: [function(e, t, r) {
        "use strict";
        var i = e("immediate");
        function u() {
        }
        var l = {}, s = ["REJECTED"], a = ["FULFILLED"], n = ["PENDING"];
        function o(e2) {
          if ("function" != typeof e2) throw new TypeError("resolver must be a function");
          this.state = n, this.queue = [], this.outcome = void 0, e2 !== u && d(this, e2);
        }
        function h2(e2, t2, r2) {
          this.promise = e2, "function" == typeof t2 && (this.onFulfilled = t2, this.callFulfilled = this.otherCallFulfilled), "function" == typeof r2 && (this.onRejected = r2, this.callRejected = this.otherCallRejected);
        }
        function f(t2, r2, n2) {
          i(function() {
            var e2;
            try {
              e2 = r2(n2);
            } catch (e3) {
              return l.reject(t2, e3);
            }
            e2 === t2 ? l.reject(t2, new TypeError("Cannot resolve promise with itself")) : l.resolve(t2, e2);
          });
        }
        function c(e2) {
          var t2 = e2 && e2.then;
          if (e2 && ("object" == typeof e2 || "function" == typeof e2) && "function" == typeof t2) return function() {
            t2.apply(e2, arguments);
          };
        }
        function d(t2, e2) {
          var r2 = false;
          function n2(e3) {
            r2 || (r2 = true, l.reject(t2, e3));
          }
          function i2(e3) {
            r2 || (r2 = true, l.resolve(t2, e3));
          }
          var s2 = p(function() {
            e2(i2, n2);
          });
          "error" === s2.status && n2(s2.value);
        }
        function p(e2, t2) {
          var r2 = {};
          try {
            r2.value = e2(t2), r2.status = "success";
          } catch (e3) {
            r2.status = "error", r2.value = e3;
          }
          return r2;
        }
        (t.exports = o).prototype.finally = function(t2) {
          if ("function" != typeof t2) return this;
          var r2 = this.constructor;
          return this.then(function(e2) {
            return r2.resolve(t2()).then(function() {
              return e2;
            });
          }, function(e2) {
            return r2.resolve(t2()).then(function() {
              throw e2;
            });
          });
        }, o.prototype.catch = function(e2) {
          return this.then(null, e2);
        }, o.prototype.then = function(e2, t2) {
          if ("function" != typeof e2 && this.state === a || "function" != typeof t2 && this.state === s) return this;
          var r2 = new this.constructor(u);
          this.state !== n ? f(r2, this.state === a ? e2 : t2, this.outcome) : this.queue.push(new h2(r2, e2, t2));
          return r2;
        }, h2.prototype.callFulfilled = function(e2) {
          l.resolve(this.promise, e2);
        }, h2.prototype.otherCallFulfilled = function(e2) {
          f(this.promise, this.onFulfilled, e2);
        }, h2.prototype.callRejected = function(e2) {
          l.reject(this.promise, e2);
        }, h2.prototype.otherCallRejected = function(e2) {
          f(this.promise, this.onRejected, e2);
        }, l.resolve = function(e2, t2) {
          var r2 = p(c, t2);
          if ("error" === r2.status) return l.reject(e2, r2.value);
          var n2 = r2.value;
          if (n2) d(e2, n2);
          else {
            e2.state = a, e2.outcome = t2;
            for (var i2 = -1, s2 = e2.queue.length; ++i2 < s2; ) e2.queue[i2].callFulfilled(t2);
          }
          return e2;
        }, l.reject = function(e2, t2) {
          e2.state = s, e2.outcome = t2;
          for (var r2 = -1, n2 = e2.queue.length; ++r2 < n2; ) e2.queue[r2].callRejected(t2);
          return e2;
        }, o.resolve = function(e2) {
          if (e2 instanceof this) return e2;
          return l.resolve(new this(u), e2);
        }, o.reject = function(e2) {
          var t2 = new this(u);
          return l.reject(t2, e2);
        }, o.all = function(e2) {
          var r2 = this;
          if ("[object Array]" !== Object.prototype.toString.call(e2)) return this.reject(new TypeError("must be an array"));
          var n2 = e2.length, i2 = false;
          if (!n2) return this.resolve([]);
          var s2 = new Array(n2), a2 = 0, t2 = -1, o2 = new this(u);
          for (; ++t2 < n2; ) h3(e2[t2], t2);
          return o2;
          function h3(e3, t3) {
            r2.resolve(e3).then(function(e4) {
              s2[t3] = e4, ++a2 !== n2 || i2 || (i2 = true, l.resolve(o2, s2));
            }, function(e4) {
              i2 || (i2 = true, l.reject(o2, e4));
            });
          }
        }, o.race = function(e2) {
          var t2 = this;
          if ("[object Array]" !== Object.prototype.toString.call(e2)) return this.reject(new TypeError("must be an array"));
          var r2 = e2.length, n2 = false;
          if (!r2) return this.resolve([]);
          var i2 = -1, s2 = new this(u);
          for (; ++i2 < r2; ) a2 = e2[i2], t2.resolve(a2).then(function(e3) {
            n2 || (n2 = true, l.resolve(s2, e3));
          }, function(e3) {
            n2 || (n2 = true, l.reject(s2, e3));
          });
          var a2;
          return s2;
        };
      }, { immediate: 36 }], 38: [function(e, t, r) {
        "use strict";
        var n = {};
        (0, e("./lib/utils/common").assign)(n, e("./lib/deflate"), e("./lib/inflate"), e("./lib/zlib/constants")), t.exports = n;
      }, { "./lib/deflate": 39, "./lib/inflate": 40, "./lib/utils/common": 41, "./lib/zlib/constants": 44 }], 39: [function(e, t, r) {
        "use strict";
        var a = e("./zlib/deflate"), o = e("./utils/common"), h2 = e("./utils/strings"), i = e("./zlib/messages"), s = e("./zlib/zstream"), u = Object.prototype.toString, l = 0, f = -1, c = 0, d = 8;
        function p(e2) {
          if (!(this instanceof p)) return new p(e2);
          this.options = o.assign({ level: f, method: d, chunkSize: 16384, windowBits: 15, memLevel: 8, strategy: c, to: "" }, e2 || {});
          var t2 = this.options;
          t2.raw && 0 < t2.windowBits ? t2.windowBits = -t2.windowBits : t2.gzip && 0 < t2.windowBits && t2.windowBits < 16 && (t2.windowBits += 16), this.err = 0, this.msg = "", this.ended = false, this.chunks = [], this.strm = new s(), this.strm.avail_out = 0;
          var r2 = a.deflateInit2(this.strm, t2.level, t2.method, t2.windowBits, t2.memLevel, t2.strategy);
          if (r2 !== l) throw new Error(i[r2]);
          if (t2.header && a.deflateSetHeader(this.strm, t2.header), t2.dictionary) {
            var n2;
            if (n2 = "string" == typeof t2.dictionary ? h2.string2buf(t2.dictionary) : "[object ArrayBuffer]" === u.call(t2.dictionary) ? new Uint8Array(t2.dictionary) : t2.dictionary, (r2 = a.deflateSetDictionary(this.strm, n2)) !== l) throw new Error(i[r2]);
            this._dict_set = true;
          }
        }
        function n(e2, t2) {
          var r2 = new p(t2);
          if (r2.push(e2, true), r2.err) throw r2.msg || i[r2.err];
          return r2.result;
        }
        p.prototype.push = function(e2, t2) {
          var r2, n2, i2 = this.strm, s2 = this.options.chunkSize;
          if (this.ended) return false;
          n2 = t2 === ~~t2 ? t2 : true === t2 ? 4 : 0, "string" == typeof e2 ? i2.input = h2.string2buf(e2) : "[object ArrayBuffer]" === u.call(e2) ? i2.input = new Uint8Array(e2) : i2.input = e2, i2.next_in = 0, i2.avail_in = i2.input.length;
          do {
            if (0 === i2.avail_out && (i2.output = new o.Buf8(s2), i2.next_out = 0, i2.avail_out = s2), 1 !== (r2 = a.deflate(i2, n2)) && r2 !== l) return this.onEnd(r2), !(this.ended = true);
            0 !== i2.avail_out && (0 !== i2.avail_in || 4 !== n2 && 2 !== n2) || ("string" === this.options.to ? this.onData(h2.buf2binstring(o.shrinkBuf(i2.output, i2.next_out))) : this.onData(o.shrinkBuf(i2.output, i2.next_out)));
          } while ((0 < i2.avail_in || 0 === i2.avail_out) && 1 !== r2);
          return 4 === n2 ? (r2 = a.deflateEnd(this.strm), this.onEnd(r2), this.ended = true, r2 === l) : 2 !== n2 || (this.onEnd(l), !(i2.avail_out = 0));
        }, p.prototype.onData = function(e2) {
          this.chunks.push(e2);
        }, p.prototype.onEnd = function(e2) {
          e2 === l && ("string" === this.options.to ? this.result = this.chunks.join("") : this.result = o.flattenChunks(this.chunks)), this.chunks = [], this.err = e2, this.msg = this.strm.msg;
        }, r.Deflate = p, r.deflate = n, r.deflateRaw = function(e2, t2) {
          return (t2 = t2 || {}).raw = true, n(e2, t2);
        }, r.gzip = function(e2, t2) {
          return (t2 = t2 || {}).gzip = true, n(e2, t2);
        };
      }, { "./utils/common": 41, "./utils/strings": 42, "./zlib/deflate": 46, "./zlib/messages": 51, "./zlib/zstream": 53 }], 40: [function(e, t, r) {
        "use strict";
        var c = e("./zlib/inflate"), d = e("./utils/common"), p = e("./utils/strings"), m = e("./zlib/constants"), n = e("./zlib/messages"), i = e("./zlib/zstream"), s = e("./zlib/gzheader"), _ = Object.prototype.toString;
        function a(e2) {
          if (!(this instanceof a)) return new a(e2);
          this.options = d.assign({ chunkSize: 16384, windowBits: 0, to: "" }, e2 || {});
          var t2 = this.options;
          t2.raw && 0 <= t2.windowBits && t2.windowBits < 16 && (t2.windowBits = -t2.windowBits, 0 === t2.windowBits && (t2.windowBits = -15)), !(0 <= t2.windowBits && t2.windowBits < 16) || e2 && e2.windowBits || (t2.windowBits += 32), 15 < t2.windowBits && t2.windowBits < 48 && 0 == (15 & t2.windowBits) && (t2.windowBits |= 15), this.err = 0, this.msg = "", this.ended = false, this.chunks = [], this.strm = new i(), this.strm.avail_out = 0;
          var r2 = c.inflateInit2(this.strm, t2.windowBits);
          if (r2 !== m.Z_OK) throw new Error(n[r2]);
          this.header = new s(), c.inflateGetHeader(this.strm, this.header);
        }
        function o(e2, t2) {
          var r2 = new a(t2);
          if (r2.push(e2, true), r2.err) throw r2.msg || n[r2.err];
          return r2.result;
        }
        a.prototype.push = function(e2, t2) {
          var r2, n2, i2, s2, a2, o2, h2 = this.strm, u = this.options.chunkSize, l = this.options.dictionary, f = false;
          if (this.ended) return false;
          n2 = t2 === ~~t2 ? t2 : true === t2 ? m.Z_FINISH : m.Z_NO_FLUSH, "string" == typeof e2 ? h2.input = p.binstring2buf(e2) : "[object ArrayBuffer]" === _.call(e2) ? h2.input = new Uint8Array(e2) : h2.input = e2, h2.next_in = 0, h2.avail_in = h2.input.length;
          do {
            if (0 === h2.avail_out && (h2.output = new d.Buf8(u), h2.next_out = 0, h2.avail_out = u), (r2 = c.inflate(h2, m.Z_NO_FLUSH)) === m.Z_NEED_DICT && l && (o2 = "string" == typeof l ? p.string2buf(l) : "[object ArrayBuffer]" === _.call(l) ? new Uint8Array(l) : l, r2 = c.inflateSetDictionary(this.strm, o2)), r2 === m.Z_BUF_ERROR && true === f && (r2 = m.Z_OK, f = false), r2 !== m.Z_STREAM_END && r2 !== m.Z_OK) return this.onEnd(r2), !(this.ended = true);
            h2.next_out && (0 !== h2.avail_out && r2 !== m.Z_STREAM_END && (0 !== h2.avail_in || n2 !== m.Z_FINISH && n2 !== m.Z_SYNC_FLUSH) || ("string" === this.options.to ? (i2 = p.utf8border(h2.output, h2.next_out), s2 = h2.next_out - i2, a2 = p.buf2string(h2.output, i2), h2.next_out = s2, h2.avail_out = u - s2, s2 && d.arraySet(h2.output, h2.output, i2, s2, 0), this.onData(a2)) : this.onData(d.shrinkBuf(h2.output, h2.next_out)))), 0 === h2.avail_in && 0 === h2.avail_out && (f = true);
          } while ((0 < h2.avail_in || 0 === h2.avail_out) && r2 !== m.Z_STREAM_END);
          return r2 === m.Z_STREAM_END && (n2 = m.Z_FINISH), n2 === m.Z_FINISH ? (r2 = c.inflateEnd(this.strm), this.onEnd(r2), this.ended = true, r2 === m.Z_OK) : n2 !== m.Z_SYNC_FLUSH || (this.onEnd(m.Z_OK), !(h2.avail_out = 0));
        }, a.prototype.onData = function(e2) {
          this.chunks.push(e2);
        }, a.prototype.onEnd = function(e2) {
          e2 === m.Z_OK && ("string" === this.options.to ? this.result = this.chunks.join("") : this.result = d.flattenChunks(this.chunks)), this.chunks = [], this.err = e2, this.msg = this.strm.msg;
        }, r.Inflate = a, r.inflate = o, r.inflateRaw = function(e2, t2) {
          return (t2 = t2 || {}).raw = true, o(e2, t2);
        }, r.ungzip = o;
      }, { "./utils/common": 41, "./utils/strings": 42, "./zlib/constants": 44, "./zlib/gzheader": 47, "./zlib/inflate": 49, "./zlib/messages": 51, "./zlib/zstream": 53 }], 41: [function(e, t, r) {
        "use strict";
        var n = "undefined" != typeof Uint8Array && "undefined" != typeof Uint16Array && "undefined" != typeof Int32Array;
        r.assign = function(e2) {
          for (var t2 = Array.prototype.slice.call(arguments, 1); t2.length; ) {
            var r2 = t2.shift();
            if (r2) {
              if ("object" != typeof r2) throw new TypeError(r2 + "must be non-object");
              for (var n2 in r2) r2.hasOwnProperty(n2) && (e2[n2] = r2[n2]);
            }
          }
          return e2;
        }, r.shrinkBuf = function(e2, t2) {
          return e2.length === t2 ? e2 : e2.subarray ? e2.subarray(0, t2) : (e2.length = t2, e2);
        };
        var i = { arraySet: function(e2, t2, r2, n2, i2) {
          if (t2.subarray && e2.subarray) e2.set(t2.subarray(r2, r2 + n2), i2);
          else for (var s2 = 0; s2 < n2; s2++) e2[i2 + s2] = t2[r2 + s2];
        }, flattenChunks: function(e2) {
          var t2, r2, n2, i2, s2, a;
          for (t2 = n2 = 0, r2 = e2.length; t2 < r2; t2++) n2 += e2[t2].length;
          for (a = new Uint8Array(n2), t2 = i2 = 0, r2 = e2.length; t2 < r2; t2++) s2 = e2[t2], a.set(s2, i2), i2 += s2.length;
          return a;
        } }, s = { arraySet: function(e2, t2, r2, n2, i2) {
          for (var s2 = 0; s2 < n2; s2++) e2[i2 + s2] = t2[r2 + s2];
        }, flattenChunks: function(e2) {
          return [].concat.apply([], e2);
        } };
        r.setTyped = function(e2) {
          e2 ? (r.Buf8 = Uint8Array, r.Buf16 = Uint16Array, r.Buf32 = Int32Array, r.assign(r, i)) : (r.Buf8 = Array, r.Buf16 = Array, r.Buf32 = Array, r.assign(r, s));
        }, r.setTyped(n);
      }, {}], 42: [function(e, t, r) {
        "use strict";
        var h2 = e("./common"), i = true, s = true;
        try {
          String.fromCharCode.apply(null, [0]);
        } catch (e2) {
          i = false;
        }
        try {
          String.fromCharCode.apply(null, new Uint8Array(1));
        } catch (e2) {
          s = false;
        }
        for (var u = new h2.Buf8(256), n = 0; n < 256; n++) u[n] = 252 <= n ? 6 : 248 <= n ? 5 : 240 <= n ? 4 : 224 <= n ? 3 : 192 <= n ? 2 : 1;
        function l(e2, t2) {
          if (t2 < 65537 && (e2.subarray && s || !e2.subarray && i)) return String.fromCharCode.apply(null, h2.shrinkBuf(e2, t2));
          for (var r2 = "", n2 = 0; n2 < t2; n2++) r2 += String.fromCharCode(e2[n2]);
          return r2;
        }
        u[254] = u[254] = 1, r.string2buf = function(e2) {
          var t2, r2, n2, i2, s2, a = e2.length, o = 0;
          for (i2 = 0; i2 < a; i2++) 55296 == (64512 & (r2 = e2.charCodeAt(i2))) && i2 + 1 < a && 56320 == (64512 & (n2 = e2.charCodeAt(i2 + 1))) && (r2 = 65536 + (r2 - 55296 << 10) + (n2 - 56320), i2++), o += r2 < 128 ? 1 : r2 < 2048 ? 2 : r2 < 65536 ? 3 : 4;
          for (t2 = new h2.Buf8(o), i2 = s2 = 0; s2 < o; i2++) 55296 == (64512 & (r2 = e2.charCodeAt(i2))) && i2 + 1 < a && 56320 == (64512 & (n2 = e2.charCodeAt(i2 + 1))) && (r2 = 65536 + (r2 - 55296 << 10) + (n2 - 56320), i2++), r2 < 128 ? t2[s2++] = r2 : (r2 < 2048 ? t2[s2++] = 192 | r2 >>> 6 : (r2 < 65536 ? t2[s2++] = 224 | r2 >>> 12 : (t2[s2++] = 240 | r2 >>> 18, t2[s2++] = 128 | r2 >>> 12 & 63), t2[s2++] = 128 | r2 >>> 6 & 63), t2[s2++] = 128 | 63 & r2);
          return t2;
        }, r.buf2binstring = function(e2) {
          return l(e2, e2.length);
        }, r.binstring2buf = function(e2) {
          for (var t2 = new h2.Buf8(e2.length), r2 = 0, n2 = t2.length; r2 < n2; r2++) t2[r2] = e2.charCodeAt(r2);
          return t2;
        }, r.buf2string = function(e2, t2) {
          var r2, n2, i2, s2, a = t2 || e2.length, o = new Array(2 * a);
          for (r2 = n2 = 0; r2 < a; ) if ((i2 = e2[r2++]) < 128) o[n2++] = i2;
          else if (4 < (s2 = u[i2])) o[n2++] = 65533, r2 += s2 - 1;
          else {
            for (i2 &= 2 === s2 ? 31 : 3 === s2 ? 15 : 7; 1 < s2 && r2 < a; ) i2 = i2 << 6 | 63 & e2[r2++], s2--;
            1 < s2 ? o[n2++] = 65533 : i2 < 65536 ? o[n2++] = i2 : (i2 -= 65536, o[n2++] = 55296 | i2 >> 10 & 1023, o[n2++] = 56320 | 1023 & i2);
          }
          return l(o, n2);
        }, r.utf8border = function(e2, t2) {
          var r2;
          for ((t2 = t2 || e2.length) > e2.length && (t2 = e2.length), r2 = t2 - 1; 0 <= r2 && 128 == (192 & e2[r2]); ) r2--;
          return r2 < 0 ? t2 : 0 === r2 ? t2 : r2 + u[e2[r2]] > t2 ? r2 : t2;
        };
      }, { "./common": 41 }], 43: [function(e, t, r) {
        "use strict";
        t.exports = function(e2, t2, r2, n) {
          for (var i = 65535 & e2 | 0, s = e2 >>> 16 & 65535 | 0, a = 0; 0 !== r2; ) {
            for (r2 -= a = 2e3 < r2 ? 2e3 : r2; s = s + (i = i + t2[n++] | 0) | 0, --a; ) ;
            i %= 65521, s %= 65521;
          }
          return i | s << 16 | 0;
        };
      }, {}], 44: [function(e, t, r) {
        "use strict";
        t.exports = { Z_NO_FLUSH: 0, Z_PARTIAL_FLUSH: 1, Z_SYNC_FLUSH: 2, Z_FULL_FLUSH: 3, Z_FINISH: 4, Z_BLOCK: 5, Z_TREES: 6, Z_OK: 0, Z_STREAM_END: 1, Z_NEED_DICT: 2, Z_ERRNO: -1, Z_STREAM_ERROR: -2, Z_DATA_ERROR: -3, Z_BUF_ERROR: -5, Z_NO_COMPRESSION: 0, Z_BEST_SPEED: 1, Z_BEST_COMPRESSION: 9, Z_DEFAULT_COMPRESSION: -1, Z_FILTERED: 1, Z_HUFFMAN_ONLY: 2, Z_RLE: 3, Z_FIXED: 4, Z_DEFAULT_STRATEGY: 0, Z_BINARY: 0, Z_TEXT: 1, Z_UNKNOWN: 2, Z_DEFLATED: 8 };
      }, {}], 45: [function(e, t, r) {
        "use strict";
        var o = function() {
          for (var e2, t2 = [], r2 = 0; r2 < 256; r2++) {
            e2 = r2;
            for (var n = 0; n < 8; n++) e2 = 1 & e2 ? 3988292384 ^ e2 >>> 1 : e2 >>> 1;
            t2[r2] = e2;
          }
          return t2;
        }();
        t.exports = function(e2, t2, r2, n) {
          var i = o, s = n + r2;
          e2 ^= -1;
          for (var a = n; a < s; a++) e2 = e2 >>> 8 ^ i[255 & (e2 ^ t2[a])];
          return -1 ^ e2;
        };
      }, {}], 46: [function(e, t, r) {
        "use strict";
        var h2, c = e("../utils/common"), u = e("./trees"), d = e("./adler32"), p = e("./crc32"), n = e("./messages"), l = 0, f = 4, m = 0, _ = -2, g = -1, b = 4, i = 2, v = 8, y = 9, s = 286, a = 30, o = 19, w = 2 * s + 1, k = 15, x = 3, S = 258, z = S + x + 1, C = 42, E = 113, A = 1, I = 2, O = 3, B = 4;
        function R(e2, t2) {
          return e2.msg = n[t2], t2;
        }
        function T(e2) {
          return (e2 << 1) - (4 < e2 ? 9 : 0);
        }
        function D(e2) {
          for (var t2 = e2.length; 0 <= --t2; ) e2[t2] = 0;
        }
        function F(e2) {
          var t2 = e2.state, r2 = t2.pending;
          r2 > e2.avail_out && (r2 = e2.avail_out), 0 !== r2 && (c.arraySet(e2.output, t2.pending_buf, t2.pending_out, r2, e2.next_out), e2.next_out += r2, t2.pending_out += r2, e2.total_out += r2, e2.avail_out -= r2, t2.pending -= r2, 0 === t2.pending && (t2.pending_out = 0));
        }
        function N(e2, t2) {
          u._tr_flush_block(e2, 0 <= e2.block_start ? e2.block_start : -1, e2.strstart - e2.block_start, t2), e2.block_start = e2.strstart, F(e2.strm);
        }
        function U(e2, t2) {
          e2.pending_buf[e2.pending++] = t2;
        }
        function P(e2, t2) {
          e2.pending_buf[e2.pending++] = t2 >>> 8 & 255, e2.pending_buf[e2.pending++] = 255 & t2;
        }
        function L(e2, t2) {
          var r2, n2, i2 = e2.max_chain_length, s2 = e2.strstart, a2 = e2.prev_length, o2 = e2.nice_match, h3 = e2.strstart > e2.w_size - z ? e2.strstart - (e2.w_size - z) : 0, u2 = e2.window, l2 = e2.w_mask, f2 = e2.prev, c2 = e2.strstart + S, d2 = u2[s2 + a2 - 1], p2 = u2[s2 + a2];
          e2.prev_length >= e2.good_match && (i2 >>= 2), o2 > e2.lookahead && (o2 = e2.lookahead);
          do {
            if (u2[(r2 = t2) + a2] === p2 && u2[r2 + a2 - 1] === d2 && u2[r2] === u2[s2] && u2[++r2] === u2[s2 + 1]) {
              s2 += 2, r2++;
              do {
              } while (u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && u2[++s2] === u2[++r2] && s2 < c2);
              if (n2 = S - (c2 - s2), s2 = c2 - S, a2 < n2) {
                if (e2.match_start = t2, o2 <= (a2 = n2)) break;
                d2 = u2[s2 + a2 - 1], p2 = u2[s2 + a2];
              }
            }
          } while ((t2 = f2[t2 & l2]) > h3 && 0 != --i2);
          return a2 <= e2.lookahead ? a2 : e2.lookahead;
        }
        function j(e2) {
          var t2, r2, n2, i2, s2, a2, o2, h3, u2, l2, f2 = e2.w_size;
          do {
            if (i2 = e2.window_size - e2.lookahead - e2.strstart, e2.strstart >= f2 + (f2 - z)) {
              for (c.arraySet(e2.window, e2.window, f2, f2, 0), e2.match_start -= f2, e2.strstart -= f2, e2.block_start -= f2, t2 = r2 = e2.hash_size; n2 = e2.head[--t2], e2.head[t2] = f2 <= n2 ? n2 - f2 : 0, --r2; ) ;
              for (t2 = r2 = f2; n2 = e2.prev[--t2], e2.prev[t2] = f2 <= n2 ? n2 - f2 : 0, --r2; ) ;
              i2 += f2;
            }
            if (0 === e2.strm.avail_in) break;
            if (a2 = e2.strm, o2 = e2.window, h3 = e2.strstart + e2.lookahead, u2 = i2, l2 = void 0, l2 = a2.avail_in, u2 < l2 && (l2 = u2), r2 = 0 === l2 ? 0 : (a2.avail_in -= l2, c.arraySet(o2, a2.input, a2.next_in, l2, h3), 1 === a2.state.wrap ? a2.adler = d(a2.adler, o2, l2, h3) : 2 === a2.state.wrap && (a2.adler = p(a2.adler, o2, l2, h3)), a2.next_in += l2, a2.total_in += l2, l2), e2.lookahead += r2, e2.lookahead + e2.insert >= x) for (s2 = e2.strstart - e2.insert, e2.ins_h = e2.window[s2], e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[s2 + 1]) & e2.hash_mask; e2.insert && (e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[s2 + x - 1]) & e2.hash_mask, e2.prev[s2 & e2.w_mask] = e2.head[e2.ins_h], e2.head[e2.ins_h] = s2, s2++, e2.insert--, !(e2.lookahead + e2.insert < x)); ) ;
          } while (e2.lookahead < z && 0 !== e2.strm.avail_in);
        }
        function Z(e2, t2) {
          for (var r2, n2; ; ) {
            if (e2.lookahead < z) {
              if (j(e2), e2.lookahead < z && t2 === l) return A;
              if (0 === e2.lookahead) break;
            }
            if (r2 = 0, e2.lookahead >= x && (e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[e2.strstart + x - 1]) & e2.hash_mask, r2 = e2.prev[e2.strstart & e2.w_mask] = e2.head[e2.ins_h], e2.head[e2.ins_h] = e2.strstart), 0 !== r2 && e2.strstart - r2 <= e2.w_size - z && (e2.match_length = L(e2, r2)), e2.match_length >= x) if (n2 = u._tr_tally(e2, e2.strstart - e2.match_start, e2.match_length - x), e2.lookahead -= e2.match_length, e2.match_length <= e2.max_lazy_match && e2.lookahead >= x) {
              for (e2.match_length--; e2.strstart++, e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[e2.strstart + x - 1]) & e2.hash_mask, r2 = e2.prev[e2.strstart & e2.w_mask] = e2.head[e2.ins_h], e2.head[e2.ins_h] = e2.strstart, 0 != --e2.match_length; ) ;
              e2.strstart++;
            } else e2.strstart += e2.match_length, e2.match_length = 0, e2.ins_h = e2.window[e2.strstart], e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[e2.strstart + 1]) & e2.hash_mask;
            else n2 = u._tr_tally(e2, 0, e2.window[e2.strstart]), e2.lookahead--, e2.strstart++;
            if (n2 && (N(e2, false), 0 === e2.strm.avail_out)) return A;
          }
          return e2.insert = e2.strstart < x - 1 ? e2.strstart : x - 1, t2 === f ? (N(e2, true), 0 === e2.strm.avail_out ? O : B) : e2.last_lit && (N(e2, false), 0 === e2.strm.avail_out) ? A : I;
        }
        function W(e2, t2) {
          for (var r2, n2, i2; ; ) {
            if (e2.lookahead < z) {
              if (j(e2), e2.lookahead < z && t2 === l) return A;
              if (0 === e2.lookahead) break;
            }
            if (r2 = 0, e2.lookahead >= x && (e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[e2.strstart + x - 1]) & e2.hash_mask, r2 = e2.prev[e2.strstart & e2.w_mask] = e2.head[e2.ins_h], e2.head[e2.ins_h] = e2.strstart), e2.prev_length = e2.match_length, e2.prev_match = e2.match_start, e2.match_length = x - 1, 0 !== r2 && e2.prev_length < e2.max_lazy_match && e2.strstart - r2 <= e2.w_size - z && (e2.match_length = L(e2, r2), e2.match_length <= 5 && (1 === e2.strategy || e2.match_length === x && 4096 < e2.strstart - e2.match_start) && (e2.match_length = x - 1)), e2.prev_length >= x && e2.match_length <= e2.prev_length) {
              for (i2 = e2.strstart + e2.lookahead - x, n2 = u._tr_tally(e2, e2.strstart - 1 - e2.prev_match, e2.prev_length - x), e2.lookahead -= e2.prev_length - 1, e2.prev_length -= 2; ++e2.strstart <= i2 && (e2.ins_h = (e2.ins_h << e2.hash_shift ^ e2.window[e2.strstart + x - 1]) & e2.hash_mask, r2 = e2.prev[e2.strstart & e2.w_mask] = e2.head[e2.ins_h], e2.head[e2.ins_h] = e2.strstart), 0 != --e2.prev_length; ) ;
              if (e2.match_available = 0, e2.match_length = x - 1, e2.strstart++, n2 && (N(e2, false), 0 === e2.strm.avail_out)) return A;
            } else if (e2.match_available) {
              if ((n2 = u._tr_tally(e2, 0, e2.window[e2.strstart - 1])) && N(e2, false), e2.strstart++, e2.lookahead--, 0 === e2.strm.avail_out) return A;
            } else e2.match_available = 1, e2.strstart++, e2.lookahead--;
          }
          return e2.match_available && (n2 = u._tr_tally(e2, 0, e2.window[e2.strstart - 1]), e2.match_available = 0), e2.insert = e2.strstart < x - 1 ? e2.strstart : x - 1, t2 === f ? (N(e2, true), 0 === e2.strm.avail_out ? O : B) : e2.last_lit && (N(e2, false), 0 === e2.strm.avail_out) ? A : I;
        }
        function M(e2, t2, r2, n2, i2) {
          this.good_length = e2, this.max_lazy = t2, this.nice_length = r2, this.max_chain = n2, this.func = i2;
        }
        function H() {
          this.strm = null, this.status = 0, this.pending_buf = null, this.pending_buf_size = 0, this.pending_out = 0, this.pending = 0, this.wrap = 0, this.gzhead = null, this.gzindex = 0, this.method = v, this.last_flush = -1, this.w_size = 0, this.w_bits = 0, this.w_mask = 0, this.window = null, this.window_size = 0, this.prev = null, this.head = null, this.ins_h = 0, this.hash_size = 0, this.hash_bits = 0, this.hash_mask = 0, this.hash_shift = 0, this.block_start = 0, this.match_length = 0, this.prev_match = 0, this.match_available = 0, this.strstart = 0, this.match_start = 0, this.lookahead = 0, this.prev_length = 0, this.max_chain_length = 0, this.max_lazy_match = 0, this.level = 0, this.strategy = 0, this.good_match = 0, this.nice_match = 0, this.dyn_ltree = new c.Buf16(2 * w), this.dyn_dtree = new c.Buf16(2 * (2 * a + 1)), this.bl_tree = new c.Buf16(2 * (2 * o + 1)), D(this.dyn_ltree), D(this.dyn_dtree), D(this.bl_tree), this.l_desc = null, this.d_desc = null, this.bl_desc = null, this.bl_count = new c.Buf16(k + 1), this.heap = new c.Buf16(2 * s + 1), D(this.heap), this.heap_len = 0, this.heap_max = 0, this.depth = new c.Buf16(2 * s + 1), D(this.depth), this.l_buf = 0, this.lit_bufsize = 0, this.last_lit = 0, this.d_buf = 0, this.opt_len = 0, this.static_len = 0, this.matches = 0, this.insert = 0, this.bi_buf = 0, this.bi_valid = 0;
        }
        function G(e2) {
          var t2;
          return e2 && e2.state ? (e2.total_in = e2.total_out = 0, e2.data_type = i, (t2 = e2.state).pending = 0, t2.pending_out = 0, t2.wrap < 0 && (t2.wrap = -t2.wrap), t2.status = t2.wrap ? C : E, e2.adler = 2 === t2.wrap ? 0 : 1, t2.last_flush = l, u._tr_init(t2), m) : R(e2, _);
        }
        function K(e2) {
          var t2 = G(e2);
          return t2 === m && function(e3) {
            e3.window_size = 2 * e3.w_size, D(e3.head), e3.max_lazy_match = h2[e3.level].max_lazy, e3.good_match = h2[e3.level].good_length, e3.nice_match = h2[e3.level].nice_length, e3.max_chain_length = h2[e3.level].max_chain, e3.strstart = 0, e3.block_start = 0, e3.lookahead = 0, e3.insert = 0, e3.match_length = e3.prev_length = x - 1, e3.match_available = 0, e3.ins_h = 0;
          }(e2.state), t2;
        }
        function Y(e2, t2, r2, n2, i2, s2) {
          if (!e2) return _;
          var a2 = 1;
          if (t2 === g && (t2 = 6), n2 < 0 ? (a2 = 0, n2 = -n2) : 15 < n2 && (a2 = 2, n2 -= 16), i2 < 1 || y < i2 || r2 !== v || n2 < 8 || 15 < n2 || t2 < 0 || 9 < t2 || s2 < 0 || b < s2) return R(e2, _);
          8 === n2 && (n2 = 9);
          var o2 = new H();
          return (e2.state = o2).strm = e2, o2.wrap = a2, o2.gzhead = null, o2.w_bits = n2, o2.w_size = 1 << o2.w_bits, o2.w_mask = o2.w_size - 1, o2.hash_bits = i2 + 7, o2.hash_size = 1 << o2.hash_bits, o2.hash_mask = o2.hash_size - 1, o2.hash_shift = ~~((o2.hash_bits + x - 1) / x), o2.window = new c.Buf8(2 * o2.w_size), o2.head = new c.Buf16(o2.hash_size), o2.prev = new c.Buf16(o2.w_size), o2.lit_bufsize = 1 << i2 + 6, o2.pending_buf_size = 4 * o2.lit_bufsize, o2.pending_buf = new c.Buf8(o2.pending_buf_size), o2.d_buf = 1 * o2.lit_bufsize, o2.l_buf = 3 * o2.lit_bufsize, o2.level = t2, o2.strategy = s2, o2.method = r2, K(e2);
        }
        h2 = [new M(0, 0, 0, 0, function(e2, t2) {
          var r2 = 65535;
          for (r2 > e2.pending_buf_size - 5 && (r2 = e2.pending_buf_size - 5); ; ) {
            if (e2.lookahead <= 1) {
              if (j(e2), 0 === e2.lookahead && t2 === l) return A;
              if (0 === e2.lookahead) break;
            }
            e2.strstart += e2.lookahead, e2.lookahead = 0;
            var n2 = e2.block_start + r2;
            if ((0 === e2.strstart || e2.strstart >= n2) && (e2.lookahead = e2.strstart - n2, e2.strstart = n2, N(e2, false), 0 === e2.strm.avail_out)) return A;
            if (e2.strstart - e2.block_start >= e2.w_size - z && (N(e2, false), 0 === e2.strm.avail_out)) return A;
          }
          return e2.insert = 0, t2 === f ? (N(e2, true), 0 === e2.strm.avail_out ? O : B) : (e2.strstart > e2.block_start && (N(e2, false), e2.strm.avail_out), A);
        }), new M(4, 4, 8, 4, Z), new M(4, 5, 16, 8, Z), new M(4, 6, 32, 32, Z), new M(4, 4, 16, 16, W), new M(8, 16, 32, 32, W), new M(8, 16, 128, 128, W), new M(8, 32, 128, 256, W), new M(32, 128, 258, 1024, W), new M(32, 258, 258, 4096, W)], r.deflateInit = function(e2, t2) {
          return Y(e2, t2, v, 15, 8, 0);
        }, r.deflateInit2 = Y, r.deflateReset = K, r.deflateResetKeep = G, r.deflateSetHeader = function(e2, t2) {
          return e2 && e2.state ? 2 !== e2.state.wrap ? _ : (e2.state.gzhead = t2, m) : _;
        }, r.deflate = function(e2, t2) {
          var r2, n2, i2, s2;
          if (!e2 || !e2.state || 5 < t2 || t2 < 0) return e2 ? R(e2, _) : _;
          if (n2 = e2.state, !e2.output || !e2.input && 0 !== e2.avail_in || 666 === n2.status && t2 !== f) return R(e2, 0 === e2.avail_out ? -5 : _);
          if (n2.strm = e2, r2 = n2.last_flush, n2.last_flush = t2, n2.status === C) if (2 === n2.wrap) e2.adler = 0, U(n2, 31), U(n2, 139), U(n2, 8), n2.gzhead ? (U(n2, (n2.gzhead.text ? 1 : 0) + (n2.gzhead.hcrc ? 2 : 0) + (n2.gzhead.extra ? 4 : 0) + (n2.gzhead.name ? 8 : 0) + (n2.gzhead.comment ? 16 : 0)), U(n2, 255 & n2.gzhead.time), U(n2, n2.gzhead.time >> 8 & 255), U(n2, n2.gzhead.time >> 16 & 255), U(n2, n2.gzhead.time >> 24 & 255), U(n2, 9 === n2.level ? 2 : 2 <= n2.strategy || n2.level < 2 ? 4 : 0), U(n2, 255 & n2.gzhead.os), n2.gzhead.extra && n2.gzhead.extra.length && (U(n2, 255 & n2.gzhead.extra.length), U(n2, n2.gzhead.extra.length >> 8 & 255)), n2.gzhead.hcrc && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending, 0)), n2.gzindex = 0, n2.status = 69) : (U(n2, 0), U(n2, 0), U(n2, 0), U(n2, 0), U(n2, 0), U(n2, 9 === n2.level ? 2 : 2 <= n2.strategy || n2.level < 2 ? 4 : 0), U(n2, 3), n2.status = E);
          else {
            var a2 = v + (n2.w_bits - 8 << 4) << 8;
            a2 |= (2 <= n2.strategy || n2.level < 2 ? 0 : n2.level < 6 ? 1 : 6 === n2.level ? 2 : 3) << 6, 0 !== n2.strstart && (a2 |= 32), a2 += 31 - a2 % 31, n2.status = E, P(n2, a2), 0 !== n2.strstart && (P(n2, e2.adler >>> 16), P(n2, 65535 & e2.adler)), e2.adler = 1;
          }
          if (69 === n2.status) if (n2.gzhead.extra) {
            for (i2 = n2.pending; n2.gzindex < (65535 & n2.gzhead.extra.length) && (n2.pending !== n2.pending_buf_size || (n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), F(e2), i2 = n2.pending, n2.pending !== n2.pending_buf_size)); ) U(n2, 255 & n2.gzhead.extra[n2.gzindex]), n2.gzindex++;
            n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), n2.gzindex === n2.gzhead.extra.length && (n2.gzindex = 0, n2.status = 73);
          } else n2.status = 73;
          if (73 === n2.status) if (n2.gzhead.name) {
            i2 = n2.pending;
            do {
              if (n2.pending === n2.pending_buf_size && (n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), F(e2), i2 = n2.pending, n2.pending === n2.pending_buf_size)) {
                s2 = 1;
                break;
              }
              s2 = n2.gzindex < n2.gzhead.name.length ? 255 & n2.gzhead.name.charCodeAt(n2.gzindex++) : 0, U(n2, s2);
            } while (0 !== s2);
            n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), 0 === s2 && (n2.gzindex = 0, n2.status = 91);
          } else n2.status = 91;
          if (91 === n2.status) if (n2.gzhead.comment) {
            i2 = n2.pending;
            do {
              if (n2.pending === n2.pending_buf_size && (n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), F(e2), i2 = n2.pending, n2.pending === n2.pending_buf_size)) {
                s2 = 1;
                break;
              }
              s2 = n2.gzindex < n2.gzhead.comment.length ? 255 & n2.gzhead.comment.charCodeAt(n2.gzindex++) : 0, U(n2, s2);
            } while (0 !== s2);
            n2.gzhead.hcrc && n2.pending > i2 && (e2.adler = p(e2.adler, n2.pending_buf, n2.pending - i2, i2)), 0 === s2 && (n2.status = 103);
          } else n2.status = 103;
          if (103 === n2.status && (n2.gzhead.hcrc ? (n2.pending + 2 > n2.pending_buf_size && F(e2), n2.pending + 2 <= n2.pending_buf_size && (U(n2, 255 & e2.adler), U(n2, e2.adler >> 8 & 255), e2.adler = 0, n2.status = E)) : n2.status = E), 0 !== n2.pending) {
            if (F(e2), 0 === e2.avail_out) return n2.last_flush = -1, m;
          } else if (0 === e2.avail_in && T(t2) <= T(r2) && t2 !== f) return R(e2, -5);
          if (666 === n2.status && 0 !== e2.avail_in) return R(e2, -5);
          if (0 !== e2.avail_in || 0 !== n2.lookahead || t2 !== l && 666 !== n2.status) {
            var o2 = 2 === n2.strategy ? function(e3, t3) {
              for (var r3; ; ) {
                if (0 === e3.lookahead && (j(e3), 0 === e3.lookahead)) {
                  if (t3 === l) return A;
                  break;
                }
                if (e3.match_length = 0, r3 = u._tr_tally(e3, 0, e3.window[e3.strstart]), e3.lookahead--, e3.strstart++, r3 && (N(e3, false), 0 === e3.strm.avail_out)) return A;
              }
              return e3.insert = 0, t3 === f ? (N(e3, true), 0 === e3.strm.avail_out ? O : B) : e3.last_lit && (N(e3, false), 0 === e3.strm.avail_out) ? A : I;
            }(n2, t2) : 3 === n2.strategy ? function(e3, t3) {
              for (var r3, n3, i3, s3, a3 = e3.window; ; ) {
                if (e3.lookahead <= S) {
                  if (j(e3), e3.lookahead <= S && t3 === l) return A;
                  if (0 === e3.lookahead) break;
                }
                if (e3.match_length = 0, e3.lookahead >= x && 0 < e3.strstart && (n3 = a3[i3 = e3.strstart - 1]) === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3]) {
                  s3 = e3.strstart + S;
                  do {
                  } while (n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && n3 === a3[++i3] && i3 < s3);
                  e3.match_length = S - (s3 - i3), e3.match_length > e3.lookahead && (e3.match_length = e3.lookahead);
                }
                if (e3.match_length >= x ? (r3 = u._tr_tally(e3, 1, e3.match_length - x), e3.lookahead -= e3.match_length, e3.strstart += e3.match_length, e3.match_length = 0) : (r3 = u._tr_tally(e3, 0, e3.window[e3.strstart]), e3.lookahead--, e3.strstart++), r3 && (N(e3, false), 0 === e3.strm.avail_out)) return A;
              }
              return e3.insert = 0, t3 === f ? (N(e3, true), 0 === e3.strm.avail_out ? O : B) : e3.last_lit && (N(e3, false), 0 === e3.strm.avail_out) ? A : I;
            }(n2, t2) : h2[n2.level].func(n2, t2);
            if (o2 !== O && o2 !== B || (n2.status = 666), o2 === A || o2 === O) return 0 === e2.avail_out && (n2.last_flush = -1), m;
            if (o2 === I && (1 === t2 ? u._tr_align(n2) : 5 !== t2 && (u._tr_stored_block(n2, 0, 0, false), 3 === t2 && (D(n2.head), 0 === n2.lookahead && (n2.strstart = 0, n2.block_start = 0, n2.insert = 0))), F(e2), 0 === e2.avail_out)) return n2.last_flush = -1, m;
          }
          return t2 !== f ? m : n2.wrap <= 0 ? 1 : (2 === n2.wrap ? (U(n2, 255 & e2.adler), U(n2, e2.adler >> 8 & 255), U(n2, e2.adler >> 16 & 255), U(n2, e2.adler >> 24 & 255), U(n2, 255 & e2.total_in), U(n2, e2.total_in >> 8 & 255), U(n2, e2.total_in >> 16 & 255), U(n2, e2.total_in >> 24 & 255)) : (P(n2, e2.adler >>> 16), P(n2, 65535 & e2.adler)), F(e2), 0 < n2.wrap && (n2.wrap = -n2.wrap), 0 !== n2.pending ? m : 1);
        }, r.deflateEnd = function(e2) {
          var t2;
          return e2 && e2.state ? (t2 = e2.state.status) !== C && 69 !== t2 && 73 !== t2 && 91 !== t2 && 103 !== t2 && t2 !== E && 666 !== t2 ? R(e2, _) : (e2.state = null, t2 === E ? R(e2, -3) : m) : _;
        }, r.deflateSetDictionary = function(e2, t2) {
          var r2, n2, i2, s2, a2, o2, h3, u2, l2 = t2.length;
          if (!e2 || !e2.state) return _;
          if (2 === (s2 = (r2 = e2.state).wrap) || 1 === s2 && r2.status !== C || r2.lookahead) return _;
          for (1 === s2 && (e2.adler = d(e2.adler, t2, l2, 0)), r2.wrap = 0, l2 >= r2.w_size && (0 === s2 && (D(r2.head), r2.strstart = 0, r2.block_start = 0, r2.insert = 0), u2 = new c.Buf8(r2.w_size), c.arraySet(u2, t2, l2 - r2.w_size, r2.w_size, 0), t2 = u2, l2 = r2.w_size), a2 = e2.avail_in, o2 = e2.next_in, h3 = e2.input, e2.avail_in = l2, e2.next_in = 0, e2.input = t2, j(r2); r2.lookahead >= x; ) {
            for (n2 = r2.strstart, i2 = r2.lookahead - (x - 1); r2.ins_h = (r2.ins_h << r2.hash_shift ^ r2.window[n2 + x - 1]) & r2.hash_mask, r2.prev[n2 & r2.w_mask] = r2.head[r2.ins_h], r2.head[r2.ins_h] = n2, n2++, --i2; ) ;
            r2.strstart = n2, r2.lookahead = x - 1, j(r2);
          }
          return r2.strstart += r2.lookahead, r2.block_start = r2.strstart, r2.insert = r2.lookahead, r2.lookahead = 0, r2.match_length = r2.prev_length = x - 1, r2.match_available = 0, e2.next_in = o2, e2.input = h3, e2.avail_in = a2, r2.wrap = s2, m;
        }, r.deflateInfo = "pako deflate (from Nodeca project)";
      }, { "../utils/common": 41, "./adler32": 43, "./crc32": 45, "./messages": 51, "./trees": 52 }], 47: [function(e, t, r) {
        "use strict";
        t.exports = function() {
          this.text = 0, this.time = 0, this.xflags = 0, this.os = 0, this.extra = null, this.extra_len = 0, this.name = "", this.comment = "", this.hcrc = 0, this.done = false;
        };
      }, {}], 48: [function(e, t, r) {
        "use strict";
        t.exports = function(e2, t2) {
          var r2, n, i, s, a, o, h2, u, l, f, c, d, p, m, _, g, b, v, y, w, k, x, S, z, C;
          r2 = e2.state, n = e2.next_in, z = e2.input, i = n + (e2.avail_in - 5), s = e2.next_out, C = e2.output, a = s - (t2 - e2.avail_out), o = s + (e2.avail_out - 257), h2 = r2.dmax, u = r2.wsize, l = r2.whave, f = r2.wnext, c = r2.window, d = r2.hold, p = r2.bits, m = r2.lencode, _ = r2.distcode, g = (1 << r2.lenbits) - 1, b = (1 << r2.distbits) - 1;
          e: do {
            p < 15 && (d += z[n++] << p, p += 8, d += z[n++] << p, p += 8), v = m[d & g];
            t: for (; ; ) {
              if (d >>>= y = v >>> 24, p -= y, 0 === (y = v >>> 16 & 255)) C[s++] = 65535 & v;
              else {
                if (!(16 & y)) {
                  if (0 == (64 & y)) {
                    v = m[(65535 & v) + (d & (1 << y) - 1)];
                    continue t;
                  }
                  if (32 & y) {
                    r2.mode = 12;
                    break e;
                  }
                  e2.msg = "invalid literal/length code", r2.mode = 30;
                  break e;
                }
                w = 65535 & v, (y &= 15) && (p < y && (d += z[n++] << p, p += 8), w += d & (1 << y) - 1, d >>>= y, p -= y), p < 15 && (d += z[n++] << p, p += 8, d += z[n++] << p, p += 8), v = _[d & b];
                r: for (; ; ) {
                  if (d >>>= y = v >>> 24, p -= y, !(16 & (y = v >>> 16 & 255))) {
                    if (0 == (64 & y)) {
                      v = _[(65535 & v) + (d & (1 << y) - 1)];
                      continue r;
                    }
                    e2.msg = "invalid distance code", r2.mode = 30;
                    break e;
                  }
                  if (k = 65535 & v, p < (y &= 15) && (d += z[n++] << p, (p += 8) < y && (d += z[n++] << p, p += 8)), h2 < (k += d & (1 << y) - 1)) {
                    e2.msg = "invalid distance too far back", r2.mode = 30;
                    break e;
                  }
                  if (d >>>= y, p -= y, (y = s - a) < k) {
                    if (l < (y = k - y) && r2.sane) {
                      e2.msg = "invalid distance too far back", r2.mode = 30;
                      break e;
                    }
                    if (S = c, (x = 0) === f) {
                      if (x += u - y, y < w) {
                        for (w -= y; C[s++] = c[x++], --y; ) ;
                        x = s - k, S = C;
                      }
                    } else if (f < y) {
                      if (x += u + f - y, (y -= f) < w) {
                        for (w -= y; C[s++] = c[x++], --y; ) ;
                        if (x = 0, f < w) {
                          for (w -= y = f; C[s++] = c[x++], --y; ) ;
                          x = s - k, S = C;
                        }
                      }
                    } else if (x += f - y, y < w) {
                      for (w -= y; C[s++] = c[x++], --y; ) ;
                      x = s - k, S = C;
                    }
                    for (; 2 < w; ) C[s++] = S[x++], C[s++] = S[x++], C[s++] = S[x++], w -= 3;
                    w && (C[s++] = S[x++], 1 < w && (C[s++] = S[x++]));
                  } else {
                    for (x = s - k; C[s++] = C[x++], C[s++] = C[x++], C[s++] = C[x++], 2 < (w -= 3); ) ;
                    w && (C[s++] = C[x++], 1 < w && (C[s++] = C[x++]));
                  }
                  break;
                }
              }
              break;
            }
          } while (n < i && s < o);
          n -= w = p >> 3, d &= (1 << (p -= w << 3)) - 1, e2.next_in = n, e2.next_out = s, e2.avail_in = n < i ? i - n + 5 : 5 - (n - i), e2.avail_out = s < o ? o - s + 257 : 257 - (s - o), r2.hold = d, r2.bits = p;
        };
      }, {}], 49: [function(e, t, r) {
        "use strict";
        var I = e("../utils/common"), O = e("./adler32"), B = e("./crc32"), R = e("./inffast"), T = e("./inftrees"), D = 1, F = 2, N = 0, U = -2, P = 1, n = 852, i = 592;
        function L(e2) {
          return (e2 >>> 24 & 255) + (e2 >>> 8 & 65280) + ((65280 & e2) << 8) + ((255 & e2) << 24);
        }
        function s() {
          this.mode = 0, this.last = false, this.wrap = 0, this.havedict = false, this.flags = 0, this.dmax = 0, this.check = 0, this.total = 0, this.head = null, this.wbits = 0, this.wsize = 0, this.whave = 0, this.wnext = 0, this.window = null, this.hold = 0, this.bits = 0, this.length = 0, this.offset = 0, this.extra = 0, this.lencode = null, this.distcode = null, this.lenbits = 0, this.distbits = 0, this.ncode = 0, this.nlen = 0, this.ndist = 0, this.have = 0, this.next = null, this.lens = new I.Buf16(320), this.work = new I.Buf16(288), this.lendyn = null, this.distdyn = null, this.sane = 0, this.back = 0, this.was = 0;
        }
        function a(e2) {
          var t2;
          return e2 && e2.state ? (t2 = e2.state, e2.total_in = e2.total_out = t2.total = 0, e2.msg = "", t2.wrap && (e2.adler = 1 & t2.wrap), t2.mode = P, t2.last = 0, t2.havedict = 0, t2.dmax = 32768, t2.head = null, t2.hold = 0, t2.bits = 0, t2.lencode = t2.lendyn = new I.Buf32(n), t2.distcode = t2.distdyn = new I.Buf32(i), t2.sane = 1, t2.back = -1, N) : U;
        }
        function o(e2) {
          var t2;
          return e2 && e2.state ? ((t2 = e2.state).wsize = 0, t2.whave = 0, t2.wnext = 0, a(e2)) : U;
        }
        function h2(e2, t2) {
          var r2, n2;
          return e2 && e2.state ? (n2 = e2.state, t2 < 0 ? (r2 = 0, t2 = -t2) : (r2 = 1 + (t2 >> 4), t2 < 48 && (t2 &= 15)), t2 && (t2 < 8 || 15 < t2) ? U : (null !== n2.window && n2.wbits !== t2 && (n2.window = null), n2.wrap = r2, n2.wbits = t2, o(e2))) : U;
        }
        function u(e2, t2) {
          var r2, n2;
          return e2 ? (n2 = new s(), (e2.state = n2).window = null, (r2 = h2(e2, t2)) !== N && (e2.state = null), r2) : U;
        }
        var l, f, c = true;
        function j(e2) {
          if (c) {
            var t2;
            for (l = new I.Buf32(512), f = new I.Buf32(32), t2 = 0; t2 < 144; ) e2.lens[t2++] = 8;
            for (; t2 < 256; ) e2.lens[t2++] = 9;
            for (; t2 < 280; ) e2.lens[t2++] = 7;
            for (; t2 < 288; ) e2.lens[t2++] = 8;
            for (T(D, e2.lens, 0, 288, l, 0, e2.work, { bits: 9 }), t2 = 0; t2 < 32; ) e2.lens[t2++] = 5;
            T(F, e2.lens, 0, 32, f, 0, e2.work, { bits: 5 }), c = false;
          }
          e2.lencode = l, e2.lenbits = 9, e2.distcode = f, e2.distbits = 5;
        }
        function Z(e2, t2, r2, n2) {
          var i2, s2 = e2.state;
          return null === s2.window && (s2.wsize = 1 << s2.wbits, s2.wnext = 0, s2.whave = 0, s2.window = new I.Buf8(s2.wsize)), n2 >= s2.wsize ? (I.arraySet(s2.window, t2, r2 - s2.wsize, s2.wsize, 0), s2.wnext = 0, s2.whave = s2.wsize) : (n2 < (i2 = s2.wsize - s2.wnext) && (i2 = n2), I.arraySet(s2.window, t2, r2 - n2, i2, s2.wnext), (n2 -= i2) ? (I.arraySet(s2.window, t2, r2 - n2, n2, 0), s2.wnext = n2, s2.whave = s2.wsize) : (s2.wnext += i2, s2.wnext === s2.wsize && (s2.wnext = 0), s2.whave < s2.wsize && (s2.whave += i2))), 0;
        }
        r.inflateReset = o, r.inflateReset2 = h2, r.inflateResetKeep = a, r.inflateInit = function(e2) {
          return u(e2, 15);
        }, r.inflateInit2 = u, r.inflate = function(e2, t2) {
          var r2, n2, i2, s2, a2, o2, h3, u2, l2, f2, c2, d, p, m, _, g, b, v, y, w, k, x, S, z, C = 0, E = new I.Buf8(4), A = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
          if (!e2 || !e2.state || !e2.output || !e2.input && 0 !== e2.avail_in) return U;
          12 === (r2 = e2.state).mode && (r2.mode = 13), a2 = e2.next_out, i2 = e2.output, h3 = e2.avail_out, s2 = e2.next_in, n2 = e2.input, o2 = e2.avail_in, u2 = r2.hold, l2 = r2.bits, f2 = o2, c2 = h3, x = N;
          e: for (; ; ) switch (r2.mode) {
            case P:
              if (0 === r2.wrap) {
                r2.mode = 13;
                break;
              }
              for (; l2 < 16; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if (2 & r2.wrap && 35615 === u2) {
                E[r2.check = 0] = 255 & u2, E[1] = u2 >>> 8 & 255, r2.check = B(r2.check, E, 2, 0), l2 = u2 = 0, r2.mode = 2;
                break;
              }
              if (r2.flags = 0, r2.head && (r2.head.done = false), !(1 & r2.wrap) || (((255 & u2) << 8) + (u2 >> 8)) % 31) {
                e2.msg = "incorrect header check", r2.mode = 30;
                break;
              }
              if (8 != (15 & u2)) {
                e2.msg = "unknown compression method", r2.mode = 30;
                break;
              }
              if (l2 -= 4, k = 8 + (15 & (u2 >>>= 4)), 0 === r2.wbits) r2.wbits = k;
              else if (k > r2.wbits) {
                e2.msg = "invalid window size", r2.mode = 30;
                break;
              }
              r2.dmax = 1 << k, e2.adler = r2.check = 1, r2.mode = 512 & u2 ? 10 : 12, l2 = u2 = 0;
              break;
            case 2:
              for (; l2 < 16; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if (r2.flags = u2, 8 != (255 & r2.flags)) {
                e2.msg = "unknown compression method", r2.mode = 30;
                break;
              }
              if (57344 & r2.flags) {
                e2.msg = "unknown header flags set", r2.mode = 30;
                break;
              }
              r2.head && (r2.head.text = u2 >> 8 & 1), 512 & r2.flags && (E[0] = 255 & u2, E[1] = u2 >>> 8 & 255, r2.check = B(r2.check, E, 2, 0)), l2 = u2 = 0, r2.mode = 3;
            case 3:
              for (; l2 < 32; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              r2.head && (r2.head.time = u2), 512 & r2.flags && (E[0] = 255 & u2, E[1] = u2 >>> 8 & 255, E[2] = u2 >>> 16 & 255, E[3] = u2 >>> 24 & 255, r2.check = B(r2.check, E, 4, 0)), l2 = u2 = 0, r2.mode = 4;
            case 4:
              for (; l2 < 16; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              r2.head && (r2.head.xflags = 255 & u2, r2.head.os = u2 >> 8), 512 & r2.flags && (E[0] = 255 & u2, E[1] = u2 >>> 8 & 255, r2.check = B(r2.check, E, 2, 0)), l2 = u2 = 0, r2.mode = 5;
            case 5:
              if (1024 & r2.flags) {
                for (; l2 < 16; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                r2.length = u2, r2.head && (r2.head.extra_len = u2), 512 & r2.flags && (E[0] = 255 & u2, E[1] = u2 >>> 8 & 255, r2.check = B(r2.check, E, 2, 0)), l2 = u2 = 0;
              } else r2.head && (r2.head.extra = null);
              r2.mode = 6;
            case 6:
              if (1024 & r2.flags && (o2 < (d = r2.length) && (d = o2), d && (r2.head && (k = r2.head.extra_len - r2.length, r2.head.extra || (r2.head.extra = new Array(r2.head.extra_len)), I.arraySet(r2.head.extra, n2, s2, d, k)), 512 & r2.flags && (r2.check = B(r2.check, n2, d, s2)), o2 -= d, s2 += d, r2.length -= d), r2.length)) break e;
              r2.length = 0, r2.mode = 7;
            case 7:
              if (2048 & r2.flags) {
                if (0 === o2) break e;
                for (d = 0; k = n2[s2 + d++], r2.head && k && r2.length < 65536 && (r2.head.name += String.fromCharCode(k)), k && d < o2; ) ;
                if (512 & r2.flags && (r2.check = B(r2.check, n2, d, s2)), o2 -= d, s2 += d, k) break e;
              } else r2.head && (r2.head.name = null);
              r2.length = 0, r2.mode = 8;
            case 8:
              if (4096 & r2.flags) {
                if (0 === o2) break e;
                for (d = 0; k = n2[s2 + d++], r2.head && k && r2.length < 65536 && (r2.head.comment += String.fromCharCode(k)), k && d < o2; ) ;
                if (512 & r2.flags && (r2.check = B(r2.check, n2, d, s2)), o2 -= d, s2 += d, k) break e;
              } else r2.head && (r2.head.comment = null);
              r2.mode = 9;
            case 9:
              if (512 & r2.flags) {
                for (; l2 < 16; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                if (u2 !== (65535 & r2.check)) {
                  e2.msg = "header crc mismatch", r2.mode = 30;
                  break;
                }
                l2 = u2 = 0;
              }
              r2.head && (r2.head.hcrc = r2.flags >> 9 & 1, r2.head.done = true), e2.adler = r2.check = 0, r2.mode = 12;
              break;
            case 10:
              for (; l2 < 32; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              e2.adler = r2.check = L(u2), l2 = u2 = 0, r2.mode = 11;
            case 11:
              if (0 === r2.havedict) return e2.next_out = a2, e2.avail_out = h3, e2.next_in = s2, e2.avail_in = o2, r2.hold = u2, r2.bits = l2, 2;
              e2.adler = r2.check = 1, r2.mode = 12;
            case 12:
              if (5 === t2 || 6 === t2) break e;
            case 13:
              if (r2.last) {
                u2 >>>= 7 & l2, l2 -= 7 & l2, r2.mode = 27;
                break;
              }
              for (; l2 < 3; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              switch (r2.last = 1 & u2, l2 -= 1, 3 & (u2 >>>= 1)) {
                case 0:
                  r2.mode = 14;
                  break;
                case 1:
                  if (j(r2), r2.mode = 20, 6 !== t2) break;
                  u2 >>>= 2, l2 -= 2;
                  break e;
                case 2:
                  r2.mode = 17;
                  break;
                case 3:
                  e2.msg = "invalid block type", r2.mode = 30;
              }
              u2 >>>= 2, l2 -= 2;
              break;
            case 14:
              for (u2 >>>= 7 & l2, l2 -= 7 & l2; l2 < 32; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if ((65535 & u2) != (u2 >>> 16 ^ 65535)) {
                e2.msg = "invalid stored block lengths", r2.mode = 30;
                break;
              }
              if (r2.length = 65535 & u2, l2 = u2 = 0, r2.mode = 15, 6 === t2) break e;
            case 15:
              r2.mode = 16;
            case 16:
              if (d = r2.length) {
                if (o2 < d && (d = o2), h3 < d && (d = h3), 0 === d) break e;
                I.arraySet(i2, n2, s2, d, a2), o2 -= d, s2 += d, h3 -= d, a2 += d, r2.length -= d;
                break;
              }
              r2.mode = 12;
              break;
            case 17:
              for (; l2 < 14; ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if (r2.nlen = 257 + (31 & u2), u2 >>>= 5, l2 -= 5, r2.ndist = 1 + (31 & u2), u2 >>>= 5, l2 -= 5, r2.ncode = 4 + (15 & u2), u2 >>>= 4, l2 -= 4, 286 < r2.nlen || 30 < r2.ndist) {
                e2.msg = "too many length or distance symbols", r2.mode = 30;
                break;
              }
              r2.have = 0, r2.mode = 18;
            case 18:
              for (; r2.have < r2.ncode; ) {
                for (; l2 < 3; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                r2.lens[A[r2.have++]] = 7 & u2, u2 >>>= 3, l2 -= 3;
              }
              for (; r2.have < 19; ) r2.lens[A[r2.have++]] = 0;
              if (r2.lencode = r2.lendyn, r2.lenbits = 7, S = { bits: r2.lenbits }, x = T(0, r2.lens, 0, 19, r2.lencode, 0, r2.work, S), r2.lenbits = S.bits, x) {
                e2.msg = "invalid code lengths set", r2.mode = 30;
                break;
              }
              r2.have = 0, r2.mode = 19;
            case 19:
              for (; r2.have < r2.nlen + r2.ndist; ) {
                for (; g = (C = r2.lencode[u2 & (1 << r2.lenbits) - 1]) >>> 16 & 255, b = 65535 & C, !((_ = C >>> 24) <= l2); ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                if (b < 16) u2 >>>= _, l2 -= _, r2.lens[r2.have++] = b;
                else {
                  if (16 === b) {
                    for (z = _ + 2; l2 < z; ) {
                      if (0 === o2) break e;
                      o2--, u2 += n2[s2++] << l2, l2 += 8;
                    }
                    if (u2 >>>= _, l2 -= _, 0 === r2.have) {
                      e2.msg = "invalid bit length repeat", r2.mode = 30;
                      break;
                    }
                    k = r2.lens[r2.have - 1], d = 3 + (3 & u2), u2 >>>= 2, l2 -= 2;
                  } else if (17 === b) {
                    for (z = _ + 3; l2 < z; ) {
                      if (0 === o2) break e;
                      o2--, u2 += n2[s2++] << l2, l2 += 8;
                    }
                    l2 -= _, k = 0, d = 3 + (7 & (u2 >>>= _)), u2 >>>= 3, l2 -= 3;
                  } else {
                    for (z = _ + 7; l2 < z; ) {
                      if (0 === o2) break e;
                      o2--, u2 += n2[s2++] << l2, l2 += 8;
                    }
                    l2 -= _, k = 0, d = 11 + (127 & (u2 >>>= _)), u2 >>>= 7, l2 -= 7;
                  }
                  if (r2.have + d > r2.nlen + r2.ndist) {
                    e2.msg = "invalid bit length repeat", r2.mode = 30;
                    break;
                  }
                  for (; d--; ) r2.lens[r2.have++] = k;
                }
              }
              if (30 === r2.mode) break;
              if (0 === r2.lens[256]) {
                e2.msg = "invalid code -- missing end-of-block", r2.mode = 30;
                break;
              }
              if (r2.lenbits = 9, S = { bits: r2.lenbits }, x = T(D, r2.lens, 0, r2.nlen, r2.lencode, 0, r2.work, S), r2.lenbits = S.bits, x) {
                e2.msg = "invalid literal/lengths set", r2.mode = 30;
                break;
              }
              if (r2.distbits = 6, r2.distcode = r2.distdyn, S = { bits: r2.distbits }, x = T(F, r2.lens, r2.nlen, r2.ndist, r2.distcode, 0, r2.work, S), r2.distbits = S.bits, x) {
                e2.msg = "invalid distances set", r2.mode = 30;
                break;
              }
              if (r2.mode = 20, 6 === t2) break e;
            case 20:
              r2.mode = 21;
            case 21:
              if (6 <= o2 && 258 <= h3) {
                e2.next_out = a2, e2.avail_out = h3, e2.next_in = s2, e2.avail_in = o2, r2.hold = u2, r2.bits = l2, R(e2, c2), a2 = e2.next_out, i2 = e2.output, h3 = e2.avail_out, s2 = e2.next_in, n2 = e2.input, o2 = e2.avail_in, u2 = r2.hold, l2 = r2.bits, 12 === r2.mode && (r2.back = -1);
                break;
              }
              for (r2.back = 0; g = (C = r2.lencode[u2 & (1 << r2.lenbits) - 1]) >>> 16 & 255, b = 65535 & C, !((_ = C >>> 24) <= l2); ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if (g && 0 == (240 & g)) {
                for (v = _, y = g, w = b; g = (C = r2.lencode[w + ((u2 & (1 << v + y) - 1) >> v)]) >>> 16 & 255, b = 65535 & C, !(v + (_ = C >>> 24) <= l2); ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                u2 >>>= v, l2 -= v, r2.back += v;
              }
              if (u2 >>>= _, l2 -= _, r2.back += _, r2.length = b, 0 === g) {
                r2.mode = 26;
                break;
              }
              if (32 & g) {
                r2.back = -1, r2.mode = 12;
                break;
              }
              if (64 & g) {
                e2.msg = "invalid literal/length code", r2.mode = 30;
                break;
              }
              r2.extra = 15 & g, r2.mode = 22;
            case 22:
              if (r2.extra) {
                for (z = r2.extra; l2 < z; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                r2.length += u2 & (1 << r2.extra) - 1, u2 >>>= r2.extra, l2 -= r2.extra, r2.back += r2.extra;
              }
              r2.was = r2.length, r2.mode = 23;
            case 23:
              for (; g = (C = r2.distcode[u2 & (1 << r2.distbits) - 1]) >>> 16 & 255, b = 65535 & C, !((_ = C >>> 24) <= l2); ) {
                if (0 === o2) break e;
                o2--, u2 += n2[s2++] << l2, l2 += 8;
              }
              if (0 == (240 & g)) {
                for (v = _, y = g, w = b; g = (C = r2.distcode[w + ((u2 & (1 << v + y) - 1) >> v)]) >>> 16 & 255, b = 65535 & C, !(v + (_ = C >>> 24) <= l2); ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                u2 >>>= v, l2 -= v, r2.back += v;
              }
              if (u2 >>>= _, l2 -= _, r2.back += _, 64 & g) {
                e2.msg = "invalid distance code", r2.mode = 30;
                break;
              }
              r2.offset = b, r2.extra = 15 & g, r2.mode = 24;
            case 24:
              if (r2.extra) {
                for (z = r2.extra; l2 < z; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                r2.offset += u2 & (1 << r2.extra) - 1, u2 >>>= r2.extra, l2 -= r2.extra, r2.back += r2.extra;
              }
              if (r2.offset > r2.dmax) {
                e2.msg = "invalid distance too far back", r2.mode = 30;
                break;
              }
              r2.mode = 25;
            case 25:
              if (0 === h3) break e;
              if (d = c2 - h3, r2.offset > d) {
                if ((d = r2.offset - d) > r2.whave && r2.sane) {
                  e2.msg = "invalid distance too far back", r2.mode = 30;
                  break;
                }
                p = d > r2.wnext ? (d -= r2.wnext, r2.wsize - d) : r2.wnext - d, d > r2.length && (d = r2.length), m = r2.window;
              } else m = i2, p = a2 - r2.offset, d = r2.length;
              for (h3 < d && (d = h3), h3 -= d, r2.length -= d; i2[a2++] = m[p++], --d; ) ;
              0 === r2.length && (r2.mode = 21);
              break;
            case 26:
              if (0 === h3) break e;
              i2[a2++] = r2.length, h3--, r2.mode = 21;
              break;
            case 27:
              if (r2.wrap) {
                for (; l2 < 32; ) {
                  if (0 === o2) break e;
                  o2--, u2 |= n2[s2++] << l2, l2 += 8;
                }
                if (c2 -= h3, e2.total_out += c2, r2.total += c2, c2 && (e2.adler = r2.check = r2.flags ? B(r2.check, i2, c2, a2 - c2) : O(r2.check, i2, c2, a2 - c2)), c2 = h3, (r2.flags ? u2 : L(u2)) !== r2.check) {
                  e2.msg = "incorrect data check", r2.mode = 30;
                  break;
                }
                l2 = u2 = 0;
              }
              r2.mode = 28;
            case 28:
              if (r2.wrap && r2.flags) {
                for (; l2 < 32; ) {
                  if (0 === o2) break e;
                  o2--, u2 += n2[s2++] << l2, l2 += 8;
                }
                if (u2 !== (4294967295 & r2.total)) {
                  e2.msg = "incorrect length check", r2.mode = 30;
                  break;
                }
                l2 = u2 = 0;
              }
              r2.mode = 29;
            case 29:
              x = 1;
              break e;
            case 30:
              x = -3;
              break e;
            case 31:
              return -4;
            case 32:
            default:
              return U;
          }
          return e2.next_out = a2, e2.avail_out = h3, e2.next_in = s2, e2.avail_in = o2, r2.hold = u2, r2.bits = l2, (r2.wsize || c2 !== e2.avail_out && r2.mode < 30 && (r2.mode < 27 || 4 !== t2)) && Z(e2, e2.output, e2.next_out, c2 - e2.avail_out) ? (r2.mode = 31, -4) : (f2 -= e2.avail_in, c2 -= e2.avail_out, e2.total_in += f2, e2.total_out += c2, r2.total += c2, r2.wrap && c2 && (e2.adler = r2.check = r2.flags ? B(r2.check, i2, c2, e2.next_out - c2) : O(r2.check, i2, c2, e2.next_out - c2)), e2.data_type = r2.bits + (r2.last ? 64 : 0) + (12 === r2.mode ? 128 : 0) + (20 === r2.mode || 15 === r2.mode ? 256 : 0), (0 == f2 && 0 === c2 || 4 === t2) && x === N && (x = -5), x);
        }, r.inflateEnd = function(e2) {
          if (!e2 || !e2.state) return U;
          var t2 = e2.state;
          return t2.window && (t2.window = null), e2.state = null, N;
        }, r.inflateGetHeader = function(e2, t2) {
          var r2;
          return e2 && e2.state ? 0 == (2 & (r2 = e2.state).wrap) ? U : ((r2.head = t2).done = false, N) : U;
        }, r.inflateSetDictionary = function(e2, t2) {
          var r2, n2 = t2.length;
          return e2 && e2.state ? 0 !== (r2 = e2.state).wrap && 11 !== r2.mode ? U : 11 === r2.mode && O(1, t2, n2, 0) !== r2.check ? -3 : Z(e2, t2, n2, n2) ? (r2.mode = 31, -4) : (r2.havedict = 1, N) : U;
        }, r.inflateInfo = "pako inflate (from Nodeca project)";
      }, { "../utils/common": 41, "./adler32": 43, "./crc32": 45, "./inffast": 48, "./inftrees": 50 }], 50: [function(e, t, r) {
        "use strict";
        var D = e("../utils/common"), F = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258, 0, 0], N = [16, 16, 16, 16, 16, 16, 16, 16, 17, 17, 17, 17, 18, 18, 18, 18, 19, 19, 19, 19, 20, 20, 20, 20, 21, 21, 21, 21, 16, 72, 78], U = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577, 0, 0], P = [16, 16, 16, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 22, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27, 28, 28, 29, 29, 64, 64];
        t.exports = function(e2, t2, r2, n, i, s, a, o) {
          var h2, u, l, f, c, d, p, m, _, g = o.bits, b = 0, v = 0, y = 0, w = 0, k = 0, x = 0, S = 0, z = 0, C = 0, E = 0, A = null, I = 0, O = new D.Buf16(16), B = new D.Buf16(16), R = null, T = 0;
          for (b = 0; b <= 15; b++) O[b] = 0;
          for (v = 0; v < n; v++) O[t2[r2 + v]]++;
          for (k = g, w = 15; 1 <= w && 0 === O[w]; w--) ;
          if (w < k && (k = w), 0 === w) return i[s++] = 20971520, i[s++] = 20971520, o.bits = 1, 0;
          for (y = 1; y < w && 0 === O[y]; y++) ;
          for (k < y && (k = y), b = z = 1; b <= 15; b++) if (z <<= 1, (z -= O[b]) < 0) return -1;
          if (0 < z && (0 === e2 || 1 !== w)) return -1;
          for (B[1] = 0, b = 1; b < 15; b++) B[b + 1] = B[b] + O[b];
          for (v = 0; v < n; v++) 0 !== t2[r2 + v] && (a[B[t2[r2 + v]]++] = v);
          if (d = 0 === e2 ? (A = R = a, 19) : 1 === e2 ? (A = F, I -= 257, R = N, T -= 257, 256) : (A = U, R = P, -1), b = y, c = s, S = v = E = 0, l = -1, f = (C = 1 << (x = k)) - 1, 1 === e2 && 852 < C || 2 === e2 && 592 < C) return 1;
          for (; ; ) {
            for (p = b - S, _ = a[v] < d ? (m = 0, a[v]) : a[v] > d ? (m = R[T + a[v]], A[I + a[v]]) : (m = 96, 0), h2 = 1 << b - S, y = u = 1 << x; i[c + (E >> S) + (u -= h2)] = p << 24 | m << 16 | _ | 0, 0 !== u; ) ;
            for (h2 = 1 << b - 1; E & h2; ) h2 >>= 1;
            if (0 !== h2 ? (E &= h2 - 1, E += h2) : E = 0, v++, 0 == --O[b]) {
              if (b === w) break;
              b = t2[r2 + a[v]];
            }
            if (k < b && (E & f) !== l) {
              for (0 === S && (S = k), c += y, z = 1 << (x = b - S); x + S < w && !((z -= O[x + S]) <= 0); ) x++, z <<= 1;
              if (C += 1 << x, 1 === e2 && 852 < C || 2 === e2 && 592 < C) return 1;
              i[l = E & f] = k << 24 | x << 16 | c - s | 0;
            }
          }
          return 0 !== E && (i[c + E] = b - S << 24 | 64 << 16 | 0), o.bits = k, 0;
        };
      }, { "../utils/common": 41 }], 51: [function(e, t, r) {
        "use strict";
        t.exports = { 2: "need dictionary", 1: "stream end", 0: "", "-1": "file error", "-2": "stream error", "-3": "data error", "-4": "insufficient memory", "-5": "buffer error", "-6": "incompatible version" };
      }, {}], 52: [function(e, t, r) {
        "use strict";
        var i = e("../utils/common"), o = 0, h2 = 1;
        function n(e2) {
          for (var t2 = e2.length; 0 <= --t2; ) e2[t2] = 0;
        }
        var s = 0, a = 29, u = 256, l = u + 1 + a, f = 30, c = 19, _ = 2 * l + 1, g = 15, d = 16, p = 7, m = 256, b = 16, v = 17, y = 18, w = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], k = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], x = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 7], S = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], z = new Array(2 * (l + 2));
        n(z);
        var C = new Array(2 * f);
        n(C);
        var E = new Array(512);
        n(E);
        var A = new Array(256);
        n(A);
        var I = new Array(a);
        n(I);
        var O, B, R, T = new Array(f);
        function D(e2, t2, r2, n2, i2) {
          this.static_tree = e2, this.extra_bits = t2, this.extra_base = r2, this.elems = n2, this.max_length = i2, this.has_stree = e2 && e2.length;
        }
        function F(e2, t2) {
          this.dyn_tree = e2, this.max_code = 0, this.stat_desc = t2;
        }
        function N(e2) {
          return e2 < 256 ? E[e2] : E[256 + (e2 >>> 7)];
        }
        function U(e2, t2) {
          e2.pending_buf[e2.pending++] = 255 & t2, e2.pending_buf[e2.pending++] = t2 >>> 8 & 255;
        }
        function P(e2, t2, r2) {
          e2.bi_valid > d - r2 ? (e2.bi_buf |= t2 << e2.bi_valid & 65535, U(e2, e2.bi_buf), e2.bi_buf = t2 >> d - e2.bi_valid, e2.bi_valid += r2 - d) : (e2.bi_buf |= t2 << e2.bi_valid & 65535, e2.bi_valid += r2);
        }
        function L(e2, t2, r2) {
          P(e2, r2[2 * t2], r2[2 * t2 + 1]);
        }
        function j(e2, t2) {
          for (var r2 = 0; r2 |= 1 & e2, e2 >>>= 1, r2 <<= 1, 0 < --t2; ) ;
          return r2 >>> 1;
        }
        function Z(e2, t2, r2) {
          var n2, i2, s2 = new Array(g + 1), a2 = 0;
          for (n2 = 1; n2 <= g; n2++) s2[n2] = a2 = a2 + r2[n2 - 1] << 1;
          for (i2 = 0; i2 <= t2; i2++) {
            var o2 = e2[2 * i2 + 1];
            0 !== o2 && (e2[2 * i2] = j(s2[o2]++, o2));
          }
        }
        function W(e2) {
          var t2;
          for (t2 = 0; t2 < l; t2++) e2.dyn_ltree[2 * t2] = 0;
          for (t2 = 0; t2 < f; t2++) e2.dyn_dtree[2 * t2] = 0;
          for (t2 = 0; t2 < c; t2++) e2.bl_tree[2 * t2] = 0;
          e2.dyn_ltree[2 * m] = 1, e2.opt_len = e2.static_len = 0, e2.last_lit = e2.matches = 0;
        }
        function M(e2) {
          8 < e2.bi_valid ? U(e2, e2.bi_buf) : 0 < e2.bi_valid && (e2.pending_buf[e2.pending++] = e2.bi_buf), e2.bi_buf = 0, e2.bi_valid = 0;
        }
        function H(e2, t2, r2, n2) {
          var i2 = 2 * t2, s2 = 2 * r2;
          return e2[i2] < e2[s2] || e2[i2] === e2[s2] && n2[t2] <= n2[r2];
        }
        function G(e2, t2, r2) {
          for (var n2 = e2.heap[r2], i2 = r2 << 1; i2 <= e2.heap_len && (i2 < e2.heap_len && H(t2, e2.heap[i2 + 1], e2.heap[i2], e2.depth) && i2++, !H(t2, n2, e2.heap[i2], e2.depth)); ) e2.heap[r2] = e2.heap[i2], r2 = i2, i2 <<= 1;
          e2.heap[r2] = n2;
        }
        function K(e2, t2, r2) {
          var n2, i2, s2, a2, o2 = 0;
          if (0 !== e2.last_lit) for (; n2 = e2.pending_buf[e2.d_buf + 2 * o2] << 8 | e2.pending_buf[e2.d_buf + 2 * o2 + 1], i2 = e2.pending_buf[e2.l_buf + o2], o2++, 0 === n2 ? L(e2, i2, t2) : (L(e2, (s2 = A[i2]) + u + 1, t2), 0 !== (a2 = w[s2]) && P(e2, i2 -= I[s2], a2), L(e2, s2 = N(--n2), r2), 0 !== (a2 = k[s2]) && P(e2, n2 -= T[s2], a2)), o2 < e2.last_lit; ) ;
          L(e2, m, t2);
        }
        function Y(e2, t2) {
          var r2, n2, i2, s2 = t2.dyn_tree, a2 = t2.stat_desc.static_tree, o2 = t2.stat_desc.has_stree, h3 = t2.stat_desc.elems, u2 = -1;
          for (e2.heap_len = 0, e2.heap_max = _, r2 = 0; r2 < h3; r2++) 0 !== s2[2 * r2] ? (e2.heap[++e2.heap_len] = u2 = r2, e2.depth[r2] = 0) : s2[2 * r2 + 1] = 0;
          for (; e2.heap_len < 2; ) s2[2 * (i2 = e2.heap[++e2.heap_len] = u2 < 2 ? ++u2 : 0)] = 1, e2.depth[i2] = 0, e2.opt_len--, o2 && (e2.static_len -= a2[2 * i2 + 1]);
          for (t2.max_code = u2, r2 = e2.heap_len >> 1; 1 <= r2; r2--) G(e2, s2, r2);
          for (i2 = h3; r2 = e2.heap[1], e2.heap[1] = e2.heap[e2.heap_len--], G(e2, s2, 1), n2 = e2.heap[1], e2.heap[--e2.heap_max] = r2, e2.heap[--e2.heap_max] = n2, s2[2 * i2] = s2[2 * r2] + s2[2 * n2], e2.depth[i2] = (e2.depth[r2] >= e2.depth[n2] ? e2.depth[r2] : e2.depth[n2]) + 1, s2[2 * r2 + 1] = s2[2 * n2 + 1] = i2, e2.heap[1] = i2++, G(e2, s2, 1), 2 <= e2.heap_len; ) ;
          e2.heap[--e2.heap_max] = e2.heap[1], function(e3, t3) {
            var r3, n3, i3, s3, a3, o3, h4 = t3.dyn_tree, u3 = t3.max_code, l2 = t3.stat_desc.static_tree, f2 = t3.stat_desc.has_stree, c2 = t3.stat_desc.extra_bits, d2 = t3.stat_desc.extra_base, p2 = t3.stat_desc.max_length, m2 = 0;
            for (s3 = 0; s3 <= g; s3++) e3.bl_count[s3] = 0;
            for (h4[2 * e3.heap[e3.heap_max] + 1] = 0, r3 = e3.heap_max + 1; r3 < _; r3++) p2 < (s3 = h4[2 * h4[2 * (n3 = e3.heap[r3]) + 1] + 1] + 1) && (s3 = p2, m2++), h4[2 * n3 + 1] = s3, u3 < n3 || (e3.bl_count[s3]++, a3 = 0, d2 <= n3 && (a3 = c2[n3 - d2]), o3 = h4[2 * n3], e3.opt_len += o3 * (s3 + a3), f2 && (e3.static_len += o3 * (l2[2 * n3 + 1] + a3)));
            if (0 !== m2) {
              do {
                for (s3 = p2 - 1; 0 === e3.bl_count[s3]; ) s3--;
                e3.bl_count[s3]--, e3.bl_count[s3 + 1] += 2, e3.bl_count[p2]--, m2 -= 2;
              } while (0 < m2);
              for (s3 = p2; 0 !== s3; s3--) for (n3 = e3.bl_count[s3]; 0 !== n3; ) u3 < (i3 = e3.heap[--r3]) || (h4[2 * i3 + 1] !== s3 && (e3.opt_len += (s3 - h4[2 * i3 + 1]) * h4[2 * i3], h4[2 * i3 + 1] = s3), n3--);
            }
          }(e2, t2), Z(s2, u2, e2.bl_count);
        }
        function X(e2, t2, r2) {
          var n2, i2, s2 = -1, a2 = t2[1], o2 = 0, h3 = 7, u2 = 4;
          for (0 === a2 && (h3 = 138, u2 = 3), t2[2 * (r2 + 1) + 1] = 65535, n2 = 0; n2 <= r2; n2++) i2 = a2, a2 = t2[2 * (n2 + 1) + 1], ++o2 < h3 && i2 === a2 || (o2 < u2 ? e2.bl_tree[2 * i2] += o2 : 0 !== i2 ? (i2 !== s2 && e2.bl_tree[2 * i2]++, e2.bl_tree[2 * b]++) : o2 <= 10 ? e2.bl_tree[2 * v]++ : e2.bl_tree[2 * y]++, s2 = i2, u2 = (o2 = 0) === a2 ? (h3 = 138, 3) : i2 === a2 ? (h3 = 6, 3) : (h3 = 7, 4));
        }
        function V(e2, t2, r2) {
          var n2, i2, s2 = -1, a2 = t2[1], o2 = 0, h3 = 7, u2 = 4;
          for (0 === a2 && (h3 = 138, u2 = 3), n2 = 0; n2 <= r2; n2++) if (i2 = a2, a2 = t2[2 * (n2 + 1) + 1], !(++o2 < h3 && i2 === a2)) {
            if (o2 < u2) for (; L(e2, i2, e2.bl_tree), 0 != --o2; ) ;
            else 0 !== i2 ? (i2 !== s2 && (L(e2, i2, e2.bl_tree), o2--), L(e2, b, e2.bl_tree), P(e2, o2 - 3, 2)) : o2 <= 10 ? (L(e2, v, e2.bl_tree), P(e2, o2 - 3, 3)) : (L(e2, y, e2.bl_tree), P(e2, o2 - 11, 7));
            s2 = i2, u2 = (o2 = 0) === a2 ? (h3 = 138, 3) : i2 === a2 ? (h3 = 6, 3) : (h3 = 7, 4);
          }
        }
        n(T);
        var q = false;
        function J(e2, t2, r2, n2) {
          P(e2, (s << 1) + (n2 ? 1 : 0), 3), function(e3, t3, r3, n3) {
            M(e3), n3 && (U(e3, r3), U(e3, ~r3)), i.arraySet(e3.pending_buf, e3.window, t3, r3, e3.pending), e3.pending += r3;
          }(e2, t2, r2, true);
        }
        r._tr_init = function(e2) {
          q || (function() {
            var e3, t2, r2, n2, i2, s2 = new Array(g + 1);
            for (n2 = r2 = 0; n2 < a - 1; n2++) for (I[n2] = r2, e3 = 0; e3 < 1 << w[n2]; e3++) A[r2++] = n2;
            for (A[r2 - 1] = n2, n2 = i2 = 0; n2 < 16; n2++) for (T[n2] = i2, e3 = 0; e3 < 1 << k[n2]; e3++) E[i2++] = n2;
            for (i2 >>= 7; n2 < f; n2++) for (T[n2] = i2 << 7, e3 = 0; e3 < 1 << k[n2] - 7; e3++) E[256 + i2++] = n2;
            for (t2 = 0; t2 <= g; t2++) s2[t2] = 0;
            for (e3 = 0; e3 <= 143; ) z[2 * e3 + 1] = 8, e3++, s2[8]++;
            for (; e3 <= 255; ) z[2 * e3 + 1] = 9, e3++, s2[9]++;
            for (; e3 <= 279; ) z[2 * e3 + 1] = 7, e3++, s2[7]++;
            for (; e3 <= 287; ) z[2 * e3 + 1] = 8, e3++, s2[8]++;
            for (Z(z, l + 1, s2), e3 = 0; e3 < f; e3++) C[2 * e3 + 1] = 5, C[2 * e3] = j(e3, 5);
            O = new D(z, w, u + 1, l, g), B = new D(C, k, 0, f, g), R = new D(new Array(0), x, 0, c, p);
          }(), q = true), e2.l_desc = new F(e2.dyn_ltree, O), e2.d_desc = new F(e2.dyn_dtree, B), e2.bl_desc = new F(e2.bl_tree, R), e2.bi_buf = 0, e2.bi_valid = 0, W(e2);
        }, r._tr_stored_block = J, r._tr_flush_block = function(e2, t2, r2, n2) {
          var i2, s2, a2 = 0;
          0 < e2.level ? (2 === e2.strm.data_type && (e2.strm.data_type = function(e3) {
            var t3, r3 = 4093624447;
            for (t3 = 0; t3 <= 31; t3++, r3 >>>= 1) if (1 & r3 && 0 !== e3.dyn_ltree[2 * t3]) return o;
            if (0 !== e3.dyn_ltree[18] || 0 !== e3.dyn_ltree[20] || 0 !== e3.dyn_ltree[26]) return h2;
            for (t3 = 32; t3 < u; t3++) if (0 !== e3.dyn_ltree[2 * t3]) return h2;
            return o;
          }(e2)), Y(e2, e2.l_desc), Y(e2, e2.d_desc), a2 = function(e3) {
            var t3;
            for (X(e3, e3.dyn_ltree, e3.l_desc.max_code), X(e3, e3.dyn_dtree, e3.d_desc.max_code), Y(e3, e3.bl_desc), t3 = c - 1; 3 <= t3 && 0 === e3.bl_tree[2 * S[t3] + 1]; t3--) ;
            return e3.opt_len += 3 * (t3 + 1) + 5 + 5 + 4, t3;
          }(e2), i2 = e2.opt_len + 3 + 7 >>> 3, (s2 = e2.static_len + 3 + 7 >>> 3) <= i2 && (i2 = s2)) : i2 = s2 = r2 + 5, r2 + 4 <= i2 && -1 !== t2 ? J(e2, t2, r2, n2) : 4 === e2.strategy || s2 === i2 ? (P(e2, 2 + (n2 ? 1 : 0), 3), K(e2, z, C)) : (P(e2, 4 + (n2 ? 1 : 0), 3), function(e3, t3, r3, n3) {
            var i3;
            for (P(e3, t3 - 257, 5), P(e3, r3 - 1, 5), P(e3, n3 - 4, 4), i3 = 0; i3 < n3; i3++) P(e3, e3.bl_tree[2 * S[i3] + 1], 3);
            V(e3, e3.dyn_ltree, t3 - 1), V(e3, e3.dyn_dtree, r3 - 1);
          }(e2, e2.l_desc.max_code + 1, e2.d_desc.max_code + 1, a2 + 1), K(e2, e2.dyn_ltree, e2.dyn_dtree)), W(e2), n2 && M(e2);
        }, r._tr_tally = function(e2, t2, r2) {
          return e2.pending_buf[e2.d_buf + 2 * e2.last_lit] = t2 >>> 8 & 255, e2.pending_buf[e2.d_buf + 2 * e2.last_lit + 1] = 255 & t2, e2.pending_buf[e2.l_buf + e2.last_lit] = 255 & r2, e2.last_lit++, 0 === t2 ? e2.dyn_ltree[2 * r2]++ : (e2.matches++, t2--, e2.dyn_ltree[2 * (A[r2] + u + 1)]++, e2.dyn_dtree[2 * N(t2)]++), e2.last_lit === e2.lit_bufsize - 1;
        }, r._tr_align = function(e2) {
          P(e2, 2, 3), L(e2, m, z), function(e3) {
            16 === e3.bi_valid ? (U(e3, e3.bi_buf), e3.bi_buf = 0, e3.bi_valid = 0) : 8 <= e3.bi_valid && (e3.pending_buf[e3.pending++] = 255 & e3.bi_buf, e3.bi_buf >>= 8, e3.bi_valid -= 8);
          }(e2);
        };
      }, { "../utils/common": 41 }], 53: [function(e, t, r) {
        "use strict";
        t.exports = function() {
          this.input = null, this.next_in = 0, this.avail_in = 0, this.total_in = 0, this.output = null, this.next_out = 0, this.avail_out = 0, this.total_out = 0, this.msg = "", this.state = null, this.data_type = 2, this.adler = 0;
        };
      }, {}], 54: [function(e, t, r) {
        (function(e2) {
          !function(r2, n) {
            "use strict";
            if (!r2.setImmediate) {
              var i, s, t2, a, o = 1, h2 = {}, u = false, l = r2.document, e3 = Object.getPrototypeOf && Object.getPrototypeOf(r2);
              e3 = e3 && e3.setTimeout ? e3 : r2, i = "[object process]" === {}.toString.call(r2.process) ? function(e4) {
                process.nextTick(function() {
                  c(e4);
                });
              } : function() {
                if (r2.postMessage && !r2.importScripts) {
                  var e4 = true, t3 = r2.onmessage;
                  return r2.onmessage = function() {
                    e4 = false;
                  }, r2.postMessage("", "*"), r2.onmessage = t3, e4;
                }
              }() ? (a = "setImmediate$" + Math.random() + "$", r2.addEventListener ? r2.addEventListener("message", d, false) : r2.attachEvent("onmessage", d), function(e4) {
                r2.postMessage(a + e4, "*");
              }) : r2.MessageChannel ? ((t2 = new MessageChannel()).port1.onmessage = function(e4) {
                c(e4.data);
              }, function(e4) {
                t2.port2.postMessage(e4);
              }) : l && "onreadystatechange" in l.createElement("script") ? (s = l.documentElement, function(e4) {
                var t3 = l.createElement("script");
                t3.onreadystatechange = function() {
                  c(e4), t3.onreadystatechange = null, s.removeChild(t3), t3 = null;
                }, s.appendChild(t3);
              }) : function(e4) {
                setTimeout(c, 0, e4);
              }, e3.setImmediate = function(e4) {
                "function" != typeof e4 && (e4 = new Function("" + e4));
                for (var t3 = new Array(arguments.length - 1), r3 = 0; r3 < t3.length; r3++) t3[r3] = arguments[r3 + 1];
                var n2 = { callback: e4, args: t3 };
                return h2[o] = n2, i(o), o++;
              }, e3.clearImmediate = f;
            }
            function f(e4) {
              delete h2[e4];
            }
            function c(e4) {
              if (u) setTimeout(c, 0, e4);
              else {
                var t3 = h2[e4];
                if (t3) {
                  u = true;
                  try {
                    !function(e5) {
                      var t4 = e5.callback, r3 = e5.args;
                      switch (r3.length) {
                        case 0:
                          t4();
                          break;
                        case 1:
                          t4(r3[0]);
                          break;
                        case 2:
                          t4(r3[0], r3[1]);
                          break;
                        case 3:
                          t4(r3[0], r3[1], r3[2]);
                          break;
                        default:
                          t4.apply(n, r3);
                      }
                    }(t3);
                  } finally {
                    f(e4), u = false;
                  }
                }
              }
            }
            function d(e4) {
              e4.source === r2 && "string" == typeof e4.data && 0 === e4.data.indexOf(a) && c(+e4.data.slice(a.length));
            }
          }("undefined" == typeof self ? void 0 === e2 ? this : e2 : self);
        }).call(this, "undefined" != typeof global ? global : "undefined" != typeof self ? self : "undefined" != typeof window ? window : {});
      }, {}] }, {}, [10])(10);
    });
  }
});

// client/src/entry.js
var entry_exports = {};
__export(entry_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(entry_exports);

// ../dsh-lab-agent/client/src/h.js
var import_react = __toESM(require("react"), 1);
var h = import_react.default.createElement;

// ../dsh-lab-agent/client/src/project-view-state.js
var import_react2 = require("react");

// ../dsh-lab-agent/client/src/plugin-switches.js
var STORAGE_KEY = "ibm-lab:plugin-soft";
function load() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}");
    return parsed !== null && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
var state = load();

// ../dsh-lab-agent/client/src/module-registry.js
var REGISTRY_KEY = Symbol.for("ibm.lab.workbench");

// ../dsh-lab-agent/client/src/panel-registry.js
var REGISTRY_KEY2 = Symbol.for("ibm.lab.project-panels");
function store() {
  const existing = globalThis[REGISTRY_KEY2];
  if (existing !== void 0) return existing;
  const created = { panels: /* @__PURE__ */ new Map() };
  globalThis[REGISTRY_KEY2] = created;
  return created;
}
function registerProjectPanel(panel) {
  if (panel === null || typeof panel !== "object") throw new TypeError("项目面板必须是对象");
  if (typeof panel.id !== "string" || panel.id.length === 0) throw new TypeError("项目面板缺少 id");
  if (typeof panel.render !== "function") throw new TypeError(`项目面板 ${panel.id} 缺少 render 组件`);
  const state2 = store();
  const row = Object.freeze({ label: void 0, ...panel });
  state2.panels.set(row.id, row);
  for (const listener of state2.listeners ?? []) listener();
  return () => {
    const current = state2.panels.get(row.id);
    if (current !== row) return;
    state2.panels.delete(row.id);
    for (const listener of state2.listeners ?? []) listener();
  };
}

// ../dsh-lab-agent/client/src/mode.js
var STATE_KEY = Symbol.for("ibm.lab:mode-state");

// ../dsh-lab-agent/client/src/components-core.js
var import_react3 = __toESM(require("react"), 1);

// ../dsh-lab-agent/client/src/constants.js
var KETCHER_URL = "/api/lab-ketcher/index.html";
var KETCHER_STAGE_LOADING_MS = 25e3;
var KETCHER_STAGE_EXPORT_MS = 3e4;
var KETCHER_OVERALL_MS = 75e3;
var KETCHER_RENDER_PROTOCOL = 1;
var KETCHER_DEFAULT_THEME = "#ffffff";
var normName = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

// ../dsh-lab-agent/client/src/ketcher.js
function ketcherCacheKey(smiles, { width = 560, height = 420, theme = KETCHER_DEFAULT_THEME, format = "png", natural = false } = {}) {
  const sizeKey = natural ? "natural" : `${Number(width) || 560}x${Number(height) || 420}`;
  return `v${KETCHER_RENDER_PROTOCOL}|${normName(smiles)}|${sizeKey}|${String(theme ?? KETCHER_DEFAULT_THEME).replace(/\s+/g, "").toLowerCase() || "w"}|${format === "svg" ? "svg" : "png"}`;
}
var ketcherModule = {
  iframe: null,
  ready: false,
  queue: [],
  busy: false,
  seq: 0,
  pending: {},
  // requestId → { key, smiles, resolve, timer, overall }
  // 缓存避免重复渲染同一 (结构,尺寸,主题,协议)：只缓存成功结果，
  // 失败项不缓存以便点击重试（dataURL 可能数 KB~上百 KB，适可而止）
  cache: {}
};
function ensureKetcherHiddenFrame() {
  if (ketcherModule.iframe && document.body.contains(ketcherModule.iframe)) return ketcherModule.iframe;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:560px;height:420px;border:0;opacity:0.01;pointer-events:none;z-index:-1";
  frame.src = KETCHER_URL;
  ketcherModule.iframe = frame;
  if (!ketcherModule.listenerInstalled) {
    ketcherModule.listenerInstalled = true;
    window.addEventListener("message", (event) => {
      if (!ketcherModule.iframe || event.source !== ketcherModule.iframe.contentWindow) return;
      const data = event.data || {};
      if (data?.type === "ready") {
        ketcherModule.ready = true;
        return;
      }
      if (data?.type === "image" || data?.type === "image:error") {
        const pending = ketcherModule.pending[data.requestId];
        if (pending) {
          if (data.type === "image" && data.dataUrl) ketcherModule.cache[pending.key] = data.dataUrl;
          pending.resolve(data.type === "image" ? data.dataUrl || null : null, data.type === "image:error");
        }
      }
      if (data?.type === "phase") {
        const pending = ketcherModule.pending[data.requestId];
        if (pending && data.phase) {
          clearTimeout(pending.timer);
          const stageMs = data.phase === "loading" ? KETCHER_STAGE_LOADING_MS : KETCHER_STAGE_EXPORT_MS;
          pending.timer = setTimeout(() => {
            const row = ketcherModule.pending[data.requestId];
            if (row) row.resolve(null, true);
          }, stageMs);
        }
      }
    });
  }
  document.body.appendChild(frame);
  return frame;
}
function resetKetcherHiddenFrame() {
  const old = ketcherModule.iframe;
  ketcherModule.iframe = null;
  ketcherModule.ready = false;
  try {
    old?.remove();
  } catch {
  }
  return ensureKetcherHiddenFrame();
}
function ketcherRenderSmiles(smiles, { width = 560, height = 420, theme = KETCHER_DEFAULT_THEME, format = "png", natural = false, timeoutMs = KETCHER_OVERALL_MS, readyTimeoutMs = 2e4, preserveFormat = false } = {}) {
  const key2 = ketcherCacheKey(smiles, { width, height, theme, format, natural }) + (preserveFormat ? "|source:" + smiles : "");
  if (ketcherModule.cache[key2]) return Promise.resolve(ketcherModule.cache[key2]);
  ensureKetcherHiddenFrame();
  return new Promise((resolve) => {
    const queuedJob = { key: key2, smiles: preserveFormat ? String(smiles) : normName(smiles), width: natural ? void 0 : width, height: natural ? void 0 : height, theme, format, resolve };
    ketcherModule.queue.push(queuedJob);
    const drain = () => {
      if (ketcherModule.busy || !ketcherModule.queue.length) return;
      const job = ketcherModule.queue.shift();
      ketcherModule.busy = true;
      const requestId = `k${++ketcherModule.seq}`;
      const settle = (dataUrl, resetFrame = false) => {
        if (!ketcherModule.pending[requestId]) return;
        if (ketcherModule.pending[requestId]) delete ketcherModule.pending[requestId];
        clearTimeout(stageTimer);
        clearTimeout(overallTimer);
        job.resolve(dataUrl);
        ketcherModule.busy = false;
        if (resetFrame) resetKetcherHiddenFrame();
        else drain();
      };
      const stageTimer = setTimeout(() => settle(null, true), KETCHER_STAGE_LOADING_MS);
      const overallTimer = setTimeout(() => settle(null, true), timeoutMs);
      ketcherModule.pending[requestId] = { key: job.key, smiles: job.smiles, timer: stageTimer, overall: overallTimer, resolve: settle };
      try {
        const activeFrame = ensureKetcherHiddenFrame();
        activeFrame.contentWindow.postMessage({ type: "render", smiles: job.smiles, requestId, width: job.width, height: job.height, theme: job.theme, format: job.format }, location.origin);
      } catch (error) {
        settle(null);
      }
    };
    const deadline = Date.now() + readyTimeoutMs;
    const waitReady = () => {
      if (ketcherModule.ready) {
        drain();
        return;
      }
      if (Date.now() > deadline) {
        const index = ketcherModule.queue.indexOf(queuedJob);
        if (index >= 0) ketcherModule.queue.splice(index, 1);
        queuedJob.resolve(null);
        return;
      }
      setTimeout(waitReady, 300);
    };
    waitReady();
  });
}

// ../dsh-lab-agent/client/src/desktop-client.js
var key = Symbol.for("ibm.lab.desktop-client");
function host() {
  return globalThis[key];
}
async function nativeDesktopAvailable() {
  const runtime = host();
  return runtime ? Boolean((await runtime.call("desktop_status")).available) : false;
}
async function nativeArtifact(action, input) {
  if (!await nativeDesktopAvailable()) return null;
  return await host().call("desktop_artifact", { request: { action, ...input } });
}

// ../dsh-lab-agent/client/src/lib.js
var openInEdgeViaShell = (url) => new Promise((resolve, reject) => {
  const requestId = globalThis.crypto?.randomUUID?.() ?? `edge-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let settled = false;
  const finish = (callback, value) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    window.removeEventListener("message", onResult);
    callback(value);
  };
  const onResult = (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.source !== "ibm-lab-agent-shell" || data.type !== "OPEN_IN_EDGE_RESULT" || data.requestId !== requestId) return;
    if (data.payload?.ok) finish(resolve, data.payload);
    else finish(reject, new Error(data.payload?.error || "桌面客户端未能在 Edge 中打开页面"));
  };
  const timer = setTimeout(() => finish(reject, new Error("桌面客户端未响应（未收到 open_in_edge 确认）；请检查是否运行在 iBM Lab 桌面版")), 4e3);
  window.addEventListener("message", onResult);
  try {
    window.parent.postMessage({ source: "ibm-lab-agent", type: "OPEN_IN_EDGE", requestId, url }, "*");
  } catch (reason) {
    finish(reject, reason);
  }
});
var openExternalUrl = async (url) => {
  if (!url) return;
  if (window.parent !== window) return openInEdgeViaShell(url);
  window.open(url, "_blank", "noopener,noreferrer");
};

// ../dsh-lab-agent/client/src/components-core.js
function KetcherEditorModal({ entry, onSave, onCancel }) {
  const iframeRef = (0, import_react3.useRef)(null);
  const [status, setStatus] = (0, import_react3.useState)("loading");
  const [fallbackSmiles, setFallbackSmiles] = (0, import_react3.useState)(entry?.smiles || "");
  const fallbackTimer = (0, import_react3.useRef)(null);
  const commitTimer = (0, import_react3.useRef)(null);
  const open = entry != null;
  (0, import_react3.useEffect)(() => {
    if (!open) return void 0;
    setStatus("loading");
    const onMessage = (event) => {
      const data = event.data || {};
      if (!event.source || !iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      if (data?.type === "ready") {
        if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
        setStatus("ready");
        if (entry?.smiles) {
          try {
            iframeRef.current.contentWindow.postMessage({ type: "setMolecule", smiles: entry.smiles }, "*");
          } catch {
          }
        }
        return;
      }
      if (data?.type === "molecule") {
        if (commitTimer.current) clearTimeout(commitTimer.current);
        onSave(data.smiles);
        return;
      }
      if (data?.type === "cancel") {
        if (commitTimer.current) clearTimeout(commitTimer.current);
        onCancel();
      }
    };
    window.addEventListener("message", onMessage);
    fallbackTimer.current = setTimeout(() => setStatus((current) => current === "loading" ? "timeout" : current), 15e3);
    return () => {
      window.removeEventListener("message", onMessage);
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      if (commitTimer.current) clearTimeout(commitTimer.current);
    };
  }, [open, entry?.smiles, entry?.name]);
  if (!open) return null;
  const saveFallback = () => {
    onSave(fallbackSmiles.trim());
  };
  return h(
    "div",
    { className: "sw-struct-edit", "data-layer": "ketcher", role: "dialog", "aria-modal": "true", "aria-label": `编辑 ${entry.name} 结构式` },
    h(
      "div",
      { className: "sw-struct-edit-box" },
      h(
        "div",
        { className: "sw-struct-edit-head" },
        h("b", null, `Ketcher · ${entry.name}`),
        h("small", null, status === "ready" ? "在下方编辑器绘制/修正结构，点 Ketcher 顶栏「保存结构」回写；Ketcher 为本地离线编辑器。" : status === "timeout" ? "Ketcher 加载超时，可在下方直接编辑 SMILES 文本。" : "正在加载 Ketcher 离线编辑器（首次约 10–20 秒）…"),
        h("button", { onClick: onCancel }, "关闭")
      ),
      status === "timeout" ? h(
        "div",
        { style: { flex: 1, padding: 16, background: "var(--ib-panel)", display: "flex", flexDirection: "column", gap: 10, minHeight: 0 } },
        h("textarea", { value: fallbackSmiles, onChange: (event) => setFallbackSmiles(event.target.value), placeholder: "SMILES，例如 CC(=O)Oc1ccccc1C(=O)O", style: { flex: 1, minHeight: 0, fontFamily: "ui-monospace,Consolas,monospace", fontSize: 12, border: "1px solid var(--ib-line)", borderRadius: 8, padding: 10, boxSizing: "border-box", resize: "none" } }),
        h(
          "div",
          { style: { display: "flex", justifyContent: "flex-end", gap: 8 } },
          h("button", { onClick: saveFallback, style: { border: "1px solid var(--ib-line)", background: "var(--ib-panel)", color: "var(--ib-text)", borderRadius: 8, padding: "7px 16px", cursor: "pointer", fontSize: 12 } }, "保存 SMILES")
        )
      ) : h("iframe", { ref: iframeRef, className: "sw-struct-edit-frame", title: `Ketcher 结构编辑器：${entry.name}`, src: KETCHER_URL })
    )
  );
}

// ../dsh-lab-agent/client/src/components-templates.js
var import_react4 = require("react");
function SpinSvg({ width = 14, height = 14 }) {
  return h(
    "svg",
    { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true", className: "ib-spin" },
    h("circle", { cx: 12, cy: 12, r: 8.5, stroke: "currentColor", strokeWidth: 2.4, opacity: 0.28 }),
    h("path", { d: "M12 3.5a8.5 8.5 0 0 1 8.5 8.5", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" })
  );
}

// ../dsh-lab-agent/client/src/reading-action-icons.js
var icon = (...children) => h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, ...children);
var ReadingNoteSvg = () => icon(h("path", { d: "M14 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9M7 7h4M7 11h2M7 15h2M13 15l1-4 6-6a1.4 1.4 0 0 1 2 2l-6 6-3 2ZM18 7l2 2" }));
var ConversationSvg = () => icon(h("path", { d: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2 2-6a8.5 8.5 0 1 1 18-4.5ZM7 10h9M7 14h6" }));

// ../dsh-lab-agent/client/src/entry-conversation.js
var import_react5 = require("react");
function EntryConversationButton({ sessionId, onOpen, notify }) {
  const [busy, setBusy] = (0, import_react5.useState)(false), lock = (0, import_react5.useRef)(false);
  const open = async (event) => {
    event.stopPropagation();
    if (lock.current || !sessionId || !onOpen) return;
    lock.current = true;
    setBusy(true);
    try {
      await onOpen(sessionId);
    } catch (error) {
      notify?.(error.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return h("button", { className: "ib-icon-btn", "data-kind": "conversation", "data-ready": sessionId ? "true" : "false", "aria-label": "打开科研助手对话", "aria-busy": busy, disabled: busy || !sessionId || !onOpen, title: !sessionId ? "此条目尚未绑定科研助手对话" : busy ? "正在打开对话…" : "打开此条目绑定的科研助手对话", onClick: open }, h(ConversationSvg, null));
}

// ../dsh-lab-agent/client/src/reading-context-menu.js
var import_react6 = require("react");
var import_react_dom = require("react-dom");
function ReadingContextMenu({ menu, onClose, onDelete, onDeleteOutputs, items, extraItems, label = "精读条目操作" }) {
  const root = (0, import_react6.useRef)(null);
  (0, import_react6.useLayoutEffect)(() => {
    const node = root.current, rect = node.getBoundingClientRect();
    node.style.left = Math.max(8, Math.min(menu.x, innerWidth - rect.width - 8)) + "px";
    node.style.top = Math.max(8, Math.min(menu.y, innerHeight - rect.height - 8)) + "px";
    node.querySelector("button")?.focus({ preventScroll: true });
  }, [menu]);
  (0, import_react6.useEffect)(() => {
    const outside = (event) => {
      if (!root.current?.contains(event.target)) onClose();
    };
    const key2 = (event) => {
      if (event.key === "Escape" || event.key === "Tab") {
        onClose();
        if (event.key === "Escape") event.preventDefault();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key2, true);
    document.addEventListener("wheel", onClose, { capture: true, passive: true });
    document.addEventListener("touchmove", onClose, { capture: true, passive: true });
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key2, true);
      document.removeEventListener("wheel", onClose, true);
      document.removeEventListener("touchmove", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);
  return (0, import_react_dom.createPortal)(h(
    "div",
    { ref: root, className: "ib-reading-context-menu", role: "menu", "aria-label": label, style: { left: menu.x, top: menu.y }, onContextMenu: (event) => event.preventDefault() },
    items ? items.map((item) => h("button", { key: item.label, type: "button", role: "menuitem", onClick: () => {
      onClose();
      item.onSelect();
    } }, item.label)) : [
      ...(extraItems ?? []).map((item) => h("button", { key: "extra-" + item.label, type: "button", role: "menuitem", onClick: () => {
        onClose();
        item.onSelect();
      } }, item.label)),
      onDeleteOutputs ? h("button", { key: "outputs", type: "button", role: "menuitem", onClick: () => {
        onClose();
        onDeleteOutputs(menu.reportIds);
      } }, "删除产出文件…") : null,
      h("button", { key: "delete", type: "button", role: "menuitem", onClick: () => {
        onClose();
        onDelete(menu.reportIds);
      } }, menu.reportIds.length > 1 ? `删除选中的 ${menu.reportIds.length} 篇` : onDeleteOutputs ? "删除条目及文件…" : "删除")
    ]
  ), document.body);
}

// ../dsh-lab-agent/client/src/reading-interactions.js
var import_react7 = require("react");

// ../dsh-lab-agent/client/src/reading-link-upload.js
var import_react8 = require("react");

// ../dsh-lab-agent/client/src/reader-host.js
var HOST_KEY = Symbol.for("ibm.lab.reader-host");

// ../dsh-lab-agent/client/src/subagent-host.js
var HOST_KEY2 = Symbol.for("ibm.lab.subagent-host");

// ../dsh-lab-agent/client/src/file-encoding.js
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`无法读取文件：${file?.name ?? "未命名"}`));
    reader.onload = () => {
      const value = String(reader.result ?? "");
      const comma = value.indexOf(",");
      if (comma < 0) reject(new Error(`无法编码文件：${file?.name ?? "未命名"}`));
      else resolve(value.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

// ../dsh-lab-agent/client/src/sdk.js
function injectStyle(id, css) {
  if (typeof document === "undefined" || document.head === void 0) return () => {
  };
  const previous = document.getElementById(id);
  if (previous !== null) previous.remove();
  const style = document.createElement("style");
  style.id = id;
  style.textContent = String(css ?? "");
  document.head.appendChild(style);
  return () => {
    if (style.parentNode !== null) style.remove();
  };
}

// client/src/components-nmr.js
var import_react16 = require("react");
var import_react_dom4 = require("react-dom");

// client/src/nmr-input-zone.js
var import_react9 = require("react");

// client/src/nmr-files.js
var NMR_DATA_ACCEPT = ".zip,.mnova,.jdx,.dx,.jcamp";
var NMR_STRUCTURE_ACCEPT = ".mol,.sdf,.cdx,.cdxml,.mrv,.cml,.smi,.smiles,.inchi,.png,.jpg,.jpeg,.webp,.bmp,.gif,.svg";
var isNmrData = (name) => /\.(zip|mnova|jdx|dx|jcamp)$/i.test(name);
var isNmrStructure = (name) => /\.(mol|sdf|cdx|cdxml|mrv|cml|smi|smiles|inchi|png|jpe?g|webp|bmp|gif|svg)$/i.test(name);
function nmrDropFiles(dataTransfer) {
  const entries = Array.from(dataTransfer.items || []).map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((entry) => entry.isDirectory)) return Promise.resolve(Array.from(dataTransfer.files || []));
  return Promise.all(entries.map(async (entry) => {
    if (entry.isFile) return new Promise((resolve, reject) => entry.file(resolve, reject));
    const { default: JSZip } = await Promise.resolve().then(() => __toESM(require_jszip_min(), 1)), zip = new JSZip();
    let count = 0, total = 0;
    const visit = async (node, path) => {
      if (node.isFile) {
        const file = await new Promise((resolve, reject) => node.file(resolve, reject));
        count++;
        total += file.size;
        if (count > 5e3 || total > 25 * 1024 * 1024) throw Error("FID 目录超过 25 MB 或文件数量过多，请先压缩为 ZIP 后选择文件");
        zip.file(path, await file.arrayBuffer());
        return;
      }
      const reader = node.createReader();
      for (; ; ) {
        const children = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!children.length) break;
        for (const child of children) await visit(child, path + "/" + child.name);
      }
    };
    await visit(entry, entry.name);
    return new File([await zip.generateAsync({ type: "blob", compression: "DEFLATE" })], entry.name + ".zip", { type: "application/zip" });
  }));
}

// client/src/nmr-input-zone.js
function NmrInputZone({ kind, name, drawn, busy, onFiles, onDraw }) {
  const picker = (0, import_react9.useRef)(null), depth = (0, import_react9.useRef)(0), [dragging, setDragging] = (0, import_react9.useState)(false);
  const structure = kind === "structure", label = structure ? "分子结构式" : "核磁原始数据";
  const isFiles = (event) => Array.from(event.dataTransfer?.types || []).includes("Files");
  const claim = (event) => {
    if (!isFiles(event)) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  return h(
    "section",
    {
      className: "ib-nmr-input-zone",
      "data-nmr-input": kind,
      "data-selected": name || drawn ? "true" : void 0,
      "data-dragging": dragging ? "true" : void 0,
      onDragEnter: (event) => {
        if (claim(event)) {
          depth.current++;
          setDragging(true);
        }
      },
      onDragOver: (event) => {
        if (claim(event)) event.dataTransfer.dropEffect = "copy";
      },
      onDragLeave: (event) => {
        if (claim(event) && --depth.current <= 0) {
          depth.current = 0;
          setDragging(false);
        }
      },
      onDrop: (event) => {
        if (!claim(event)) return;
        depth.current = 0;
        setDragging(false);
        onFiles(nmrDropFiles(event.dataTransfer));
      }
    },
    h(
      "button",
      { type: "button", className: "ib-nmr-input-pick", "aria-label": "选择" + label, disabled: busy, onClick: () => picker.current?.click() },
      h("span", { className: "ib-nmr-pick-icon", "aria-hidden": true }, h("svg", { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: structure ? "m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 3 5 3v6l-5 3-5-3V9l5-3Z" : "M3 4v16h18M6 15h3l2-8 3 10 2-6h4" }))),
      h("b", null, label),
      h("span", { className: "ib-nmr-input-name", title: name }, name || (drawn ? "已绘制分子结构" : "拖拽到这里，或点击选择文件")),
      h("small", null, structure ? "MOL、SDF、CDXML 或 PNG/JPG/WebP 等结构文件/图片" : "FID 文件夹拖入、ZIP、Mnova、JCAMP")
    ),
    h("input", { ref: picker, type: "file", hidden: true, accept: structure ? NMR_STRUCTURE_ACCEPT : NMR_DATA_ACCEPT, "aria-label": "上传" + label, disabled: busy, onChange: (event) => {
      const files = Array.from(event.target.files || []);
      event.target.value = "";
      if (files.length) onFiles(Promise.resolve(files));
    } }),
    structure ? h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm ib-nmr-draw-button", disabled: busy, onClick: onDraw }, drawn ? "重新绘制" : "绘制结构式") : null
  );
}

// client/src/nmr-simulation-settings.js
var import_react10 = require("react");
var import_react_dom2 = require("react-dom");

// src/nmr/simulation.js
var SIMULATION_SOLVENTS = ["CDCl3", "DMSO-d6", "D2O", "CD3OD", "Acetone-d6", "CD3CN", "C6D6"];

// client/src/nmr-simulation-settings.js
function NmrSimulationSettings({ row, onClose, onGenerate }) {
  const defaults = { nucleus: "1H", solvent: "CDCl3", frequencyMHz: 400, massMg: 10, volumeMl: 0.6, linewidthHz: 1.5, temperatureK: 298, scans: 16, includeExchangeable: false };
  const [p, setP] = (0, import_react10.useState)({ ...defaults, ...row.simulationJob?.parameters || {} }), [error, setError] = (0, import_react10.useState)("");
  const set = (key2, value) => setP((old) => ({ ...old, [key2]: value }));
  const number = (key2, label, min, max) => h("label", { className: "ib-field" }, h("span", null, label), h("input", { type: "number", step: "any", min, max, value: p[key2], onChange: (e) => set(key2, e.target.value) }));
  const select = (key2, label, choices) => h("label", { className: "ib-field" }, h("span", null, label), h("select", { value: p[key2], onChange: (e) => {
    set(key2, e.target.value);
    if (key2 === "nucleus") set("frequencyMHz", e.target.value === "1H" ? 400 : 100);
  } }, choices.map((v) => h("option", { key: v, value: v }, v))));
  return (0, import_react_dom2.createPortal)(h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (e) => {
    if (e.target === e.currentTarget) onClose();
  } }, h(
    "section",
    { className: "ib-nmr-form ib-nmr-sim-settings", role: "dialog", "aria-modal": true, "aria-label": "核磁模拟设置" },
    h("h3", null, "核磁模拟设置"),
    h("p", null, row.title),
    h("div", { className: "ib-form-grid" }, select("nucleus", "核种", ["1H", "13C"]), select("solvent", "氘代溶剂", SIMULATION_SOLVENTS), number("massMg", "样品质量 / mg", 1e-3, 1e4), number("volumeMl", "溶剂体积 / mL", 0.01, 1e3)),
    h("details", null, h("summary", null, "更多条件"), h("div", { className: "ib-form-grid" }, number("frequencyMHz", "观测核频率 / MHz", 10, 1500), number("linewidthHz", "线宽 / Hz", 0.1, 100), number("temperatureK", "温度 / K", 180, 400), number("scans", "扫描次数", 1, 1e5)), h("label", null, h("input", { type: "checkbox", checked: p.includeExchangeable, onChange: (e) => set("includeExchangeable", e.target.checked) }), " 显示交换氢预测")),
    h("p", { className: "ib-muted" }, "科研助手将依据结构和可用证据建立峰模型，再生成合成 FID；不确定的峰不会伪装为实测。"),
    error ? h("p", { className: "ib-error", role: "alert" }, error) : null,
    h("div", { className: "ib-form-foot" }, h("button", { className: "ib-act", type: "button", onClick: onClose }, "取消"), h("button", { className: "ib-act", "data-kind": "accent", type: "button", onClick: () => {
      try {
        const values = Object.entries(p).filter(([key2]) => !["nucleus", "solvent", "includeExchangeable"].includes(key2));
        if (values.some(([, value]) => !Number.isFinite(Number(value)) || Number(value) <= 0)) throw Error("请填写有效的正数参数");
        onGenerate(p);
      } catch (e) {
        setError(e.message);
      }
    } }, "生成"))
  )), document.body);
}

// client/src/nmr-delete-dialog.js
var import_react11 = require("react");
var import_react_dom3 = require("react-dom");
function NmrDeleteDialog({ row, mode, busy, error, onCancel, onDelete }) {
  const [selected, setSelected] = (0, import_react11.useState)([]);
  const exists = (slot) => slot === "simulation" ? !!row.simulationArtifact?.sha256 : !!row.artifacts?.[slot]?.sha256 || (row.artifactHistory || []).some((h2) => !!h2.artifacts?.[slot]?.sha256);
  const toggle = (slot) => setSelected((old) => old.includes(slot) ? old.filter((v) => v !== slot) : [...old, slot]);
  return (0, import_react_dom3.createPortal)(h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (e) => {
    if (e.target === e.currentTarget && !busy) onCancel();
  } }, h(
    "section",
    { className: "ib-nmr-form ib-nmr-delete-dialog", role: "dialog", "aria-modal": true, "aria-label": mode === "outputs" ? "删除核磁产出文件" : "删除核磁条目" },
    h("h3", null, mode === "outputs" ? "删除产出文件" : "删除条目及文件"),
    h("p", null, "核磁条目：", h("b", null, row.compound?.name || row.title || row.name)),
    mode === "outputs" ? h("p", null, "选择要删除的产出文件，条目和原始文件会保留：") : h("p", null, "将删除条目及其登记的原始核磁数据、结构文件、标峰文件、报告和模拟任务文件。此操作不可撤销。"),
    mode === "outputs" ? h("div", { className: "ib-nmr-delete-options" }, [["simulation", "模拟谱 Mnova 文件"], ["spectrum", "真实标峰 Mnova 文件（含已登记的历史版本）"], ["report", "核磁报告（含已登记的历史版本）"]].map(([slot, label]) => h("label", { key: slot }, h("input", { type: "checkbox", checked: selected.includes(slot), disabled: busy || !exists(slot), onChange: () => toggle(slot) }), h("span", null, label, exists(slot) ? "" : "（没有可校验的登记文件）")))) : null,
    h("p", { className: "ib-muted" }, mode === "outputs" ? "仅删除勾选的已登记文件，未选择的文件会保留。" : "被其他条目引用的文件不会被删除；未登记且无法确认归属的辅助文件可能保留。"),
    error ? h("p", { className: "ib-error", role: "alert" }, error) : null,
    h("div", { className: "ib-form-foot" }, h("button", { className: "ib-act", disabled: busy, onClick: onCancel }, "取消"), h("button", { className: "ib-act", "data-kind": "danger", disabled: busy || mode === "outputs" && !selected.length, onClick: () => onDelete(selected) }, busy ? "正在删除…" : mode === "outputs" ? "删除所选文件" : "删除条目及文件"))
  )), document.body);
}

// client/src/use-mnova-status.js
var import_react12 = require("react");

// client/src/mnova-state.js
var MNOVA_STATUS_URL = "/api/lab-nmr-mnova-status";
var MNOVA_SETUP_GUIDE_URL = "https://polyprodrug.icu/faq-nmr.html";
function mnovaUiState(report, error = "") {
  if (!report) {
    const unknown = Boolean(error);
    return {
      phase: unknown ? "unknown" : "loading",
      degraded: false,
      canUseMnova: true,
      canSimulationLabel: true,
      level: unknown ? "unknown" : "loading",
      banner: unknown ? "无法检测本机 Mnova 状态" : "正在检测本机 Mnova…",
      detail: unknown ? `${error}；仍可尝试打开条目，失败时再按提示处理。` : "只读检测，不会启动 Mnova。",
      issues: [],
      guidance: [],
      report: null
    };
  }
  if (report.ok === false) {
    return {
      phase: "unknown",
      degraded: false,
      canUseMnova: true,
      canSimulationLabel: true,
      level: "unknown",
      banner: "无法检测本机 Mnova 状态",
      detail: `${report.error || error || "检测接口返回失败"}；仍可尝试打开条目，失败时再按提示处理。`,
      issues: [],
      guidance: [],
      report
    };
  }
  const capabilities = report.capabilities ?? {};
  const ready = capabilities.openMnova === true;
  const synthetic = report.bridge?.syntheticBridge === true;
  const bridgeError = report.bridge?.available === true && report.bridge?.error ? String(report.bridge.error) : "";
  const level = ready ? bridgeError || !synthetic ? "partial" : "ready" : "degraded";
  const version = report.mnova?.version ? ` · ${report.mnova.version}` : "";
  return {
    phase: level,
    degraded: !ready,
    canUseMnova: ready,
    canSimulationLabel: ready && synthetic,
    level,
    banner: ready ? bridgeError ? `Mnova 可用${version}；桥接自检失败` : synthetic ? `Mnova 已就绪${version}` : `Mnova 可用${version}；模拟谱自动标峰受限` : "未检测到 Mnova 或 Python 桥接，当前为只读/预览模式",
    detail: ready ? bridgeError ? `${bridgeError}；仍可尝试已有操作，失败时按定位指引修复。` : "Mnova 处理、标峰、打开 .mnova 可用。" : "已有核磁条目、结构、报告与模拟谱记录仍可查看；安装 Mnova 和 mnova_mcp 后点击「重新检测」。",
    issues: Array.isArray(report.issues) ? report.issues : [],
    guidance: Array.isArray(report.guidance) ? report.guidance : [],
    report
  };
}
function mnovaDiagnosticMeta(state2) {
  const phase = state2?.phase ?? "loading";
  if (phase === "ready") {
    return { label: "Mnova 已连接", tone: "ready", hasProblem: false };
  }
  if (phase === "partial") {
    const issues = Array.isArray(state2?.issues) ? state2.issues : [];
    const hasBridgeError = Boolean(state2?.report?.bridge?.error);
    const onlyKnownSyntheticLimitation = !hasBridgeError && state2?.canUseMnova === true && (issues.length === 0 || issues.every((item) => item?.code === "synthetic-bridge-missing"));
    if (onlyKnownSyntheticLimitation) {
      return { label: "Mnova 已连接", tone: "ready", hasProblem: false };
    }
    return { label: "Mnova 部分可用", tone: "warn", hasProblem: true };
  }
  if (phase === "degraded") {
    return { label: "Mnova 未连接", tone: "danger", hasProblem: true };
  }
  if (phase === "unknown") {
    return { label: "Mnova 状态异常", tone: "danger", hasProblem: true };
  }
  return { label: "Mnova 检测中", tone: "loading", hasProblem: false };
}
function mnovaGuideLink(state2, overrides = {}) {
  const phase = state2?.phase ?? "loading";
  const issues = Array.isArray(state2?.issues) ? state2.issues : [];
  const hasBridgeError = Boolean(state2?.report?.bridge?.error);
  const needsSetup = phase === "degraded" || hasBridgeError || issues.some((item) => item?.code && item.code !== "synthetic-bridge-missing");
  const raw = overrides.url ?? state2?.report?.docsUrl ?? globalThis.__IBM_LAB_DOCS__?.mnovaSetupUrl ?? MNOVA_SETUP_GUIDE_URL;
  const url = typeof raw === "string" && /^https?:\/\//i.test(raw.trim()) ? raw.trim() : "";
  return {
    visible: Boolean(needsSetup && url),
    needsSetup,
    url,
    label: "查看安装与配置指引 ↗"
  };
}

// client/src/use-mnova-status.js
async function readStatus(deep, force, signal) {
  const params = [];
  if (deep) params.push("deep=1");
  if (force) params.push("force=1");
  const url = params.length ? `${MNOVA_STATUS_URL}?${params.join("&")}` : MNOVA_STATUS_URL;
  const response = await fetch(url, { cache: "no-store", signal });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `检测接口返回 ${response.status}`);
  return data;
}
function useMnovaStatus() {
  const [report, setReport] = (0, import_react12.useState)(null);
  const [error, setError] = (0, import_react12.useState)("");
  const [loading, setLoading] = (0, import_react12.useState)(true);
  const [testing, setTesting] = (0, import_react12.useState)(false);
  const [latencyMs, setLatencyMs] = (0, import_react12.useState)(null);
  const run = (0, import_react12.useCallback)(async (deep = false, force = false) => {
    deep ? setTesting(true) : setLoading(true);
    setError("");
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deep ? 45e3 : 2e4);
    try {
      setReport(await readStatus(deep, force, controller.signal));
      setLatencyMs(Date.now() - started);
    } catch (reason) {
      setReport(null);
      setLatencyMs(Date.now() - started);
      setError(reason?.name === "AbortError" ? "Mnova 状态检测超时" : reason.message);
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setTesting(false);
    }
  }, []);
  (0, import_react12.useEffect)(() => {
    void run(false);
  }, [run]);
  const state2 = mnovaUiState(report, error);
  return {
    ...state2,
    report,
    error,
    loading,
    testing,
    latencyMs,
    refresh: () => run(false, true),
    testBridge: () => run(true, true)
  };
}

// client/src/progress/use-nmr-progress.js
var import_react13 = require("react");

// client/src/progress/state.js
var NMR_PROGRESS_URL = "/api/lab-nmr-progress";
var NMR_PROGRESS_STATE_LABELS = Object.freeze({
  queued: "排队中",
  running: "执行中",
  waiting: "等待处理",
  succeeded: "已完成",
  failed: "失败",
  cancelled: "已取消"
});
var KIND_LABELS = Object.freeze({
  "nmr-task": "核磁分析",
  "nmr-simulation": "模拟谱",
  operation: "处理中"
});
function progressStateLabel(state2) {
  return NMR_PROGRESS_STATE_LABELS[state2] ?? state2;
}
function progressKindLabel(entry) {
  return entry?.kind === "operation" ? entry.subtitle || KIND_LABELS.operation : KIND_LABELS[entry?.kind] ?? entry?.subtitle ?? "任务";
}
function progressTone(entry) {
  if (entry?.liveness?.state === "stalled") return "warn";
  if (entry?.state === "failed") return "danger";
  if (entry?.state === "succeeded") return "ok";
  if (entry?.state === "cancelled") return "muted";
  if (entry?.state === "running") return "run";
  return "queued";
}
function progressPercent(entry) {
  if (entry?.state === "succeeded") return 100;
  const value = Number(entry?.progress?.percent);
  if (entry?.progress?.mode !== "determinate" || !Number.isFinite(value)) return void 0;
  return Math.max(0, Math.min(100, value));
}
function progressBarText(entry) {
  if (entry?.state === "succeeded") return "100%";
  if (entry?.state === "failed") return "已失败";
  if (entry?.state === "cancelled") return "已取消";
  const percent = progressPercent(entry);
  if (percent !== void 0) return `${percent}%`;
  const stage = entry?.stage;
  if (stage?.index !== void 0 && stage?.total) return `阶段 ${stage.index + 1}/${stage.total}`;
  return "进行中";
}
function progressStageLabel(entry) {
  return entry?.stage?.label || progressStateLabel(entry?.state);
}
function canCancel(entry) {
  return Boolean(entry?.actions?.cancel && entry?.refs?.taskId && entry?.state !== "succeeded");
}
function canRetry(entry) {
  return Boolean(entry?.actions?.retry && entry?.refs?.taskId);
}
function progressSessionId(entry) {
  return entry?.session?.id;
}
function visibleProgress(snapshot) {
  return (snapshot?.tasks ?? []).filter((entry) => entry.visible !== false);
}
function progressEntriesForTask(snapshot, taskId) {
  if (!taskId) return [];
  return visibleProgress(snapshot).filter((entry) => entry.refs?.taskId === taskId);
}
function unassociatedProgressEntries(snapshot, taskIds = []) {
  const known = new Set(taskIds);
  return visibleProgress(snapshot).filter((entry) => {
    const id = entry.refs?.taskId;
    return !id || !known.has(id);
  });
}
function nmrAttentionFor(snapshot, row) {
  const entries = progressEntriesForTask(snapshot, row?.id).filter(
    (entry) => entry.state === "failed" || entry.state === "waiting" || entry.liveness?.state === "stalled"
  );
  const hasRowError = Boolean(row?.error || row?.simulationJob?.status === "failed");
  if (!entries.length && !hasRowError) return null;
  const isDanger = hasRowError || entries.some((entry) => entry.state === "failed");
  const reasons = [
    ...entries.map((entry) => `${progressKindLabel(entry)}：${entry.error?.message || progressStageLabel(entry)}`),
    ...row?.error ? [`核磁分析：${row.error}`] : [],
    ...row?.simulationJob?.status === "failed" && row.simulationJob.error ? [`模拟谱：${row.simulationJob.error}`] : []
  ];
  return {
    tone: isDanger ? "danger" : "warn",
    title: reasons.length ? `需要处理 — ${reasons.join("；")}` : "需要处理"
  };
}
function cancelNmrRequest(entry, projectId, attempt) {
  return {
    projectId,
    taskId: entry?.refs?.taskId,
    attempt,
    kind: entry?.kind,
    jobId: entry?.refs?.jobId
  };
}
function elapsedLabel(entry, now = Date.now()) {
  const start = Date.parse(entry?.startedAt ?? entry?.updatedAt ?? "");
  if (!Number.isFinite(start)) return "";
  const seconds = Math.max(0, Math.round((now - start) / 1e3));
  if (seconds < 60) return `${seconds} 秒`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分`;
}

// client/src/progress/use-nmr-progress.js
async function cancelNmrProgress(projectId, entry, attempt) {
  const response = await fetch(`${NMR_PROGRESS_URL}/cancel`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(cancelNmrRequest(entry, projectId, attempt))
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `取消接口返回 ${response.status}`);
  return data?.task;
}
async function readNmrProgress(projectId, { after, signal } = {}) {
  const params = new URLSearchParams({ projectId });
  if (after !== void 0) params.set("after", String(after));
  const response = await fetch(`${NMR_PROGRESS_URL}?${params}`, { cache: "no-store", signal });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `进度接口返回 ${response.status}`);
  return data;
}
function useNmrProgress(projectId) {
  const [snapshot, setSnapshot] = (0, import_react13.useState)(null);
  const [error, setError] = (0, import_react13.useState)("");
  const [loading, setLoading] = (0, import_react13.useState)(true);
  const generation = (0, import_react13.useRef)(0);
  const controller = (0, import_react13.useRef)(null);
  const snapshotRef = (0, import_react13.useRef)(null);
  const load2 = (0, import_react13.useCallback)(async () => {
    if (!projectId) return;
    const current = ++generation.current;
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    if (!snapshotRef.current) setLoading(true);
    try {
      const data = await readNmrProgress(projectId, { signal: next.signal });
      if (current !== generation.current) return;
      snapshotRef.current = data;
      setSnapshot(data);
      setError("");
    } catch (reason) {
      if (current !== generation.current || reason?.name === "AbortError") return;
      setError(reason.message);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [projectId]);
  (0, import_react13.useEffect)(() => {
    snapshotRef.current = null;
    setSnapshot(null);
    setError("");
    let disposed = false;
    let timer;
    const poll = async () => {
      await load2();
      if (!disposed) timer = setTimeout(poll, 1500);
    };
    void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
      generation.current += 1;
      controller.current?.abort();
    };
  }, [load2]);
  return {
    snapshot,
    tasks: snapshot?.tasks ?? [],
    error,
    loading,
    refresh: load2
  };
}

// client/src/progress/nmr-progress.js
function StateChip({ entry }) {
  const stalled = entry.liveness?.state === "stalled";
  return h(
    "span",
    { className: "ib-nmr-progress-chip", "data-tone": stalled ? "warn" : progressTone(entry) },
    stalled ? "疑似卡住" : progressStateLabel(entry.state)
  );
}
function ProgressBar({ entry }) {
  const percent = progressPercent(entry);
  const active = entry?.state === "running" || entry?.state === "queued";
  const indeterminate = percent === void 0 && active;
  if (percent === void 0 && !active) return null;
  return h("div", {
    className: "ib-nmr-progress-bar",
    "data-indeterminate": indeterminate ? "true" : "false",
    role: "progressbar",
    "aria-valuemin": 0,
    "aria-valuemax": 100,
    "aria-valuenow": percent
  }, h("i", { style: indeterminate ? void 0 : { width: `${percent}%` } }));
}
function ProgressItem({ entry, onCancel, onRetry, onOpenConversation, busy }) {
  const sessionId = progressSessionId(entry);
  return h(
    "article",
    {
      className: "ib-nmr-progress-item",
      "data-state": entry.state,
      "data-liveness": entry.liveness?.state,
      "data-kind": entry.kind
    },
    h(
      "div",
      { className: "ib-nmr-progress-row" },
      h("span", { className: "ib-nmr-progress-title", title: entry.title }, entry.title),
      h("span", { className: "ib-nmr-progress-kind" }, progressKindLabel(entry)),
      h(StateChip, { entry })
    ),
    h(
      "div",
      { className: "ib-nmr-progress-meta" },
      h("span", { className: "ib-nmr-progress-stage" }, progressStageLabel(entry)),
      h("span", null, progressBarText(entry)),
      h("span", null, elapsedLabel(entry)),
      entry.attempt ? h("span", null, `尝试 ${entry.attempt}`) : null
    ),
    h(ProgressBar, { entry }),
    entry.error?.message ? h("div", { className: "ib-nmr-progress-error", role: "alert" }, entry.error.message) : null,
    h(
      "div",
      { className: "ib-nmr-progress-actions" },
      canCancel(entry) && onCancel ? h("button", { type: "button", className: "ib-nmr-progress-btn", disabled: busy, onClick: () => onCancel(entry) }, "取消") : null,
      canRetry(entry) && onRetry ? h("button", { type: "button", className: "ib-nmr-progress-btn", disabled: busy, onClick: () => onRetry(entry) }, "重试") : null,
      sessionId && onOpenConversation ? h(EntryConversationButton, { sessionId, onOpen: onOpenConversation }) : null
    )
  );
}
function LocalItem({ local }) {
  const entry = {
    title: local.title || "处理中",
    state: "running",
    stage: { label: local.stage || "处理中" },
    progress: { mode: "indeterminate" },
    liveness: { state: "active" },
    startedAt: local.startedAt,
    updatedAt: local.startedAt
  };
  return h(
    "article",
    { className: "ib-nmr-progress-item", "data-state": "running", "data-kind": "local" },
    h(
      "div",
      { className: "ib-nmr-progress-row" },
      h(SpinSvg, null),
      h("span", { className: "ib-nmr-progress-title" }, entry.title),
      h("span", { className: "ib-nmr-progress-kind" }, local.subtitle || "面板操作"),
      h(StateChip, { entry })
    ),
    h(
      "div",
      { className: "ib-nmr-progress-meta" },
      h("span", { className: "ib-nmr-progress-stage" }, entry.stage.label),
      h("span", null, "进行中")
    ),
    h(ProgressBar, { entry })
  );
}
function NmrProgressTray({ snapshot, entries: explicitEntries, variant = "panel", title = "处理进度", error = "", local, onCancel, onRetry, onOpenConversation, busy = false }) {
  const entries = Array.isArray(explicitEntries) ? explicitEntries : visibleProgress(snapshot);
  if (!local && !entries.length && !error) return null;
  const active = entries.filter((entry) => entry.state === "running" || entry.state === "queued").length + (local ? 1 : 0);
  return h(
    "section",
    { className: "ib-nmr-progress", "data-variant": variant, "data-ibm-nmr-progress": true, "aria-label": "核磁处理进度" },
    h(
      "div",
      { className: "ib-nmr-progress-head" },
      h("b", null, title),
      h("small", null, active ? `${active} 项进行中` : `${entries.length} 项任务`)
    ),
    error ? h("div", { className: "ib-nmr-progress-error", role: "alert" }, `进度读取失败：${error}`) : null,
    h(
      "div",
      { className: "ib-nmr-progress-list" },
      local ? h(LocalItem, { key: "local", local }) : null,
      entries.map((entry) => h(ProgressItem, {
        key: entry.id,
        entry,
        onCancel,
        onRetry,
        onOpenConversation,
        busy
      }))
    )
  );
}

// client/src/journal/nmr-journal-dialog.js
var import_react14 = require("react");

// src/journal/format.js
var JOURNAL_NUCLEI = Object.freeze(["1H", "13C"]);
var DEFAULT_FREQUENCY_MHZ = Object.freeze({ "1H": 400, "13C": 101 });
var SOLVENT_LABELS = Object.freeze({
  "CDCl3": "CDCl₃",
  "CDCl₃": "CDCl₃",
  "CD3OD": "CD₃OD",
  "CD₃OD": "CD₃OD",
  "CD3CN": "CD₃CN",
  "CD₃CN": "CD₃CN",
  "DMSO-d6": "DMSO-d₆",
  "DMSO-d₆": "DMSO-d₆",
  "D2O": "D₂O",
  "D₂O": "D₂O",
  "Acetone-d6": "Acetone-d₆",
  "Acetone-d₆": "Acetone-d₆",
  "C6D6": "C₆D₆",
  "C₆D₆": "C₆D₆"
});
var MULTIPLICITY_ALIASES = Object.freeze({
  singlet: "s",
  doublet: "d",
  triplet: "t",
  quartet: "q",
  quintet: "quint",
  sextet: "sext",
  septet: "sept",
  multiplet: "m",
  "broad singlet": "br s",
  "broad doublet": "br d",
  "broad triplet": "br t",
  brs: "br s",
  brd: "br d",
  brt: "br t"
});
function finite(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label}不是有效数字`);
  return number;
}
function normalizeNucleus(nucleus, fallback = "1H") {
  const value = String(nucleus ?? fallback).trim();
  if (value === "1H" || value === "¹H" || /^h1$/i.test(value)) return "1H";
  if (value === "13C" || value === "¹³C" || /^c13$/i.test(value)) return "13C";
  throw new Error(`仅支持 1H 和 13C 的期刊格式导出（当前 ${value || "空"}）`);
}
function nucleusLabel(nucleus) {
  return normalizeNucleus(nucleus) === "13C" ? "¹³C" : "¹H";
}
function defaultFrequency(nucleus) {
  return DEFAULT_FREQUENCY_MHZ[normalizeNucleus(nucleus)];
}
var SOLVENT_LOOKUP = new Map(
  Object.entries(SOLVENT_LABELS).map(([key2, label]) => [key2.toLowerCase().replace(/\s+/g, " "), label])
);
function formatSolvent(solvent) {
  const value = String(solvent ?? "").trim().replace(/\s+/g, " ");
  if (!value) return "";
  return SOLVENT_LOOKUP.get(value.toLowerCase().replace(/\s+/g, " ")) || value;
}
function normalizeMultiplicity(value) {
  if (value === void 0 || value === null) return "";
  const key2 = String(value).trim().toLowerCase().replace(/\s+/g, " ");
  if (!key2) return "";
  return MULTIPLICITY_ALIASES[key2] || key2;
}
function formatShift(value, nucleus) {
  const ppm = finite(value, "化学位移");
  return nucleus === "13C" ? ppm.toFixed(1) : ppm.toFixed(2);
}
function formatFrequency(value, nucleus) {
  const mhz = finite(value, "谱仪频率");
  if (mhz <= 0 || mhz > 2e3) throw new Error("谱仪频率必须在 0–2000 MHz 之间");
  if (nucleus === "13C") return String(Math.round(mhz));
  const rounded = Math.round(mhz);
  if (Math.abs(mhz - rounded) < 0.25) return String(rounded);
  return Number.isInteger(mhz) ? String(mhz) : mhz.toFixed(1).replace(/0$/, "");
}
function formatIntegral(value, unit = "H") {
  const integral = finite(value, "积分");
  if (integral <= 0) throw new Error("积分必须大于 0");
  const text = Number.isInteger(integral) ? String(integral) : String(Math.round(integral * 10) / 10);
  return `${text}${unit}`;
}
function couplingValues(source) {
  if (source === void 0 || source === null || source === "") return [];
  const raw = Array.isArray(source) ? source : [source];
  const values = raw.map((value) => finite(value, "耦合常数")).filter((value) => value > 0);
  if (values.length > 4) throw new Error("单个峰最多支持 4 个 J 值");
  return values;
}
function normalizeJournalPeak(peak) {
  if (!peak || typeof peak !== "object") throw new Error("峰表条目格式无效");
  const shiftPpm = finite(peak.shiftPpm ?? peak.ppm ?? peak.shift ?? peak.delta, "化学位移");
  const multiplicity = normalizeMultiplicity(peak.multiplicity ?? peak.splitting);
  const jHz = couplingValues(peak.jHz ?? peak.j ?? peak.couplingHz ?? peak.couplings);
  const rawIntegral = peak.integral ?? peak.area ?? peak.hydrogens;
  const integral = rawIntegral === void 0 || rawIntegral === null || rawIntegral === "" ? void 0 : finite(rawIntegral, "积分");
  if (integral !== void 0 && integral <= 0) throw new Error("积分必须大于 0");
  const label = String(peak.label ?? "").trim();
  return {
    shiftPpm,
    ...multiplicity ? { multiplicity } : {},
    jHz,
    ...integral === void 0 ? {} : { integral },
    ...label ? { label } : {}
  };
}
function sortJournalPeaks(peaks, order = "desc") {
  if (order !== "asc" && order !== "desc") throw new Error("排序只能是 asc 或 desc");
  return [...peaks].map((peak, index) => ({ peak, index })).sort((a, b) => {
    const delta = order === "desc" ? b.peak.shiftPpm - a.peak.shiftPpm : a.peak.shiftPpm - b.peak.shiftPpm;
    return delta || a.index - b.index;
  }).map((entry) => entry.peak);
}
function peakText(peak, nucleus, include13CDetails) {
  const shift = formatShift(peak.shiftPpm, nucleus);
  const details = [];
  const withDetails = nucleus === "1H" || include13CDetails;
  if (withDetails && peak.multiplicity) details.push(peak.multiplicity);
  if (withDetails && peak.multiplicity && peak.multiplicity !== "s" && peak.jHz.length) {
    details.push(`J = ${peak.jHz.map((value) => value.toFixed(1)).join(", ")} Hz`);
  }
  if (nucleus === "1H" && peak.integral !== void 0) details.push(formatIntegral(peak.integral, "H"));
  else if (nucleus === "13C" && include13CDetails && peak.integral !== void 0) details.push(formatIntegral(peak.integral, "C"));
  return details.length ? `${shift} (${details.join(", ")})` : shift;
}
function formatJournal({ nucleus = "1H", solvent, frequencyMHz, peaks, order = "desc", include13CDetails = false } = {}) {
  const normalizedNucleus = normalizeNucleus(nucleus);
  if (!Array.isArray(peaks) || !peaks.length) throw new Error("缺少可导出的峰表");
  const normalizedPeaks = sortJournalPeaks(peaks.map(normalizeJournalPeak), order);
  const frequency = frequencyMHz === void 0 || frequencyMHz === null || frequencyMHz === "" ? defaultFrequency(normalizedNucleus) : frequencyMHz;
  const solventText = formatSolvent(solvent);
  const header = `${nucleusLabel(normalizedNucleus)} NMR (${formatFrequency(frequency, normalizedNucleus)} MHz${solventText ? `, ${solventText}` : ""}) δ `;
  const body = normalizedPeaks.map((peak) => peakText(peak, normalizedNucleus, include13CDetails)).join(", ");
  return `${header}${body}.`;
}
function formatJournalDataset(entries, { order = "desc", include13CDetails = false } = {}) {
  if (!Array.isArray(entries) || !entries.length) throw new Error("没有可导出的核磁峰表");
  const lines = entries.map((entry) => formatJournal({ ...entry, order, include13CDetails }));
  return lines.join("\n");
}

// client/src/journal/state.js
function journalDataOf(row) {
  const data = row?.journalData;
  if (!data || !Array.isArray(data.peaks) || !data.peaks.length) return null;
  try {
    const nucleus = normalizeNucleus(data.nucleus || row.nucleus || "1H");
    return {
      ...data,
      nucleus,
      solvent: String(data.solvent || row.deuteratedSolvent || "").trim(),
      frequencyMHz: Number.isFinite(Number(data.frequencyMHz)) ? Number(data.frequencyMHz) : defaultFrequency(nucleus)
    };
  } catch {
    return null;
  }
}
function journalRows(rows) {
  return (rows || []).filter((row) => journalDataOf(row));
}
function journalMissingRows(rows) {
  return (rows || []).filter((row) => !journalDataOf(row));
}
function hasSimulationJournal(rows) {
  return (rows || []).some((row) => journalDataOf(row)?.source === "simulation");
}
function journalConfigFor(rows) {
  const data = (rows || []).map(journalDataOf).filter(Boolean);
  const nuclei = [...new Set(data.map((entry) => entry.nucleus))];
  const frequencies = {};
  for (const nucleus of nuclei) {
    const values = [...new Set(data.filter((entry) => entry.nucleus === nucleus).map((entry) => entry.frequencyMHz).filter((value) => Number.isFinite(value)))];
    frequencies[nucleus] = values.length === 1 ? values[0] : "";
  }
  const solvents = [...new Set(data.map((entry) => entry.solvent).filter(Boolean))];
  return {
    nuclei,
    frequencies,
    solvent: solvents.length === 1 ? solvents[0] : ""
  };
}
function frequencyValue(value, fallback) {
  if (value === void 0 || value === null || value === "") return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error("谱仪频率不是有效数字");
  return number;
}
function journalTextFor(row, { solvent = "", frequencyMHz = "", order = "desc", include13CDetails = false } = {}) {
  const data = journalDataOf(row);
  if (!data) throw new Error("该条目尚未登记可导出的峰表");
  return formatJournal({
    nucleus: data.nucleus,
    solvent: String(solvent || "").trim() || data.solvent,
    frequencyMHz: frequencyValue(frequencyMHz, data.frequencyMHz),
    peaks: data.peaks,
    order,
    include13CDetails
  });
}
function journalDatasetText(rows, { solvent = "", frequencies = {}, order = "desc", include13CDetails = false } = {}) {
  const entries = journalRows(rows).map((row) => {
    const data = journalDataOf(row);
    return {
      nucleus: data.nucleus,
      solvent: String(solvent || "").trim() || data.solvent,
      frequencyMHz: frequencyValue(frequencies?.[data.nucleus], data.frequencyMHz),
      peaks: data.peaks
    };
  });
  if (!entries.length) throw new Error("当前数据集没有已登记峰表的核磁条目");
  return {
    text: formatJournalDataset(entries, { order, include13CDetails }),
    count: entries.length,
    missing: journalMissingRows(rows).length,
    hasSimulation: hasSimulationJournal(rows)
  };
}
function journalPreview({ mode, rows, row, solvent, frequencyMHz, frequencies, order, include13CDetails = false }) {
  try {
    if (mode === "dataset") {
      const result = journalDatasetText(rows, { solvent, frequencies, order, include13CDetails });
      return { text: result.text, count: result.count, missing: result.missing, hasSimulation: result.hasSimulation };
    }
    return { text: journalTextFor(row, { solvent, frequencyMHz, order, include13CDetails }), count: 1, missing: 0, hasSimulation: journalDataOf(row)?.source === "simulation" };
  } catch (error) {
    return { text: "", count: 0, missing: 0, error: error.message };
  }
}
function assistantGate(row, { onSubmitTask, onOpenConversation } = {}) {
  const sessionId = row?.sessionId || row?.conversationSessionId;
  if (!sessionId) return { enabled: false, sessionId: "", mode: "none", reason: "该条目尚未绑定科研助手对话；完成一次分析后可追问" };
  if (typeof onSubmitTask === "function") return { enabled: true, sessionId, mode: "submit", reason: "" };
  if (typeof onOpenConversation === "function") return { enabled: true, sessionId, mode: "open", reason: "" };
  return { enabled: false, sessionId, mode: "none", reason: "当前项目面板未提供会话发送能力（A5 待对齐）" };
}
function assistantPrompt({ projectId, row, journalText = "", question = "" }) {
  const title = row?.compound?.name || row?.title || row?.id || "核磁条目";
  const lines = [
    "请分析这个核磁条目的异常峰位或归属问题。",
    `课题：${projectId || "未提供"}`,
    `条目：${title}（taskId=${row?.id || "未提供"}）`,
    `谱核：${row?.nucleus || "1H"}；氘代溶剂：${row?.deuteratedSolvent || "未登记"}`
  ];
  if (journalText.trim()) lines.push("", "当前期刊格式文本：", journalText.trim());
  lines.push("", "我的疑问：", question.trim() || "请检查峰位、多重度、J 值与积分是否存在异常归属。");
  lines.push("", "请结合结构、实测谱和已有产物说明可能的归属错误、杂峰、溶剂峰或积分问题，并给出可核实依据；在我明确要求前不要修改条目产物。");
  return lines.join("\n");
}
async function copyText(text, { navigatorObject = globalThis.navigator, documentObject = globalThis.document } = {}) {
  if (!text) throw new Error("没有可复制的内容");
  if (navigatorObject?.clipboard?.writeText) {
    await navigatorObject.clipboard.writeText(text);
    return true;
  }
  if (!documentObject?.createElement || !documentObject?.body) throw new Error("当前环境不支持复制，请手动选择文本");
  const area = documentObject.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  documentObject.body.appendChild(area);
  area.select();
  const copied = documentObject.execCommand?.("copy") === true;
  documentObject.body.removeChild(area);
  if (!copied) throw new Error("复制失败，请手动选择文本");
  return true;
}

// client/src/journal/nmr-journal-dialog.js
function FrequencyField({ nucleus, value, onChange, disabled, placeholder }) {
  const label = nucleus === "13C" ? "¹³C 频率（MHz）" : "¹H 频率（MHz）";
  return h(
    "label",
    { className: "ib-field" },
    h("span", null, label),
    h("input", {
      type: "number",
      min: 1,
      max: 2e3,
      step: nucleus === "13C" ? 1 : 1,
      value,
      placeholder,
      disabled,
      onChange: (event) => onChange(nucleus, event.target.value)
    })
  );
}
function NmrJournalDialog({ mode = "entry", row, rows = [], onClose, notify }) {
  const scopedRows = mode === "dataset" ? rows : [row];
  const config = journalConfigFor(scopedRows);
  const [solvent, setSolvent] = (0, import_react14.useState)(config.solvent || "");
  const [frequencies, setFrequencies] = (0, import_react14.useState)(() => ({ ...config.frequencies }));
  const [order, setOrder] = (0, import_react14.useState)("desc");
  const [details13C, setDetails13C] = (0, import_react14.useState)(false);
  const [copied, setCopied] = (0, import_react14.useState)("");
  const [error, setError] = (0, import_react14.useState)("");
  const frequenciesForPreview = mode === "dataset" ? frequencies : { [row?.journalData?.nucleus || row?.nucleus || "1H"]: frequencies[row?.journalData?.nucleus || row?.nucleus || "1H"] };
  const preview = journalPreview({
    mode,
    rows,
    row,
    solvent,
    frequencyMHz: frequenciesForPreview[row?.journalData?.nucleus || row?.nucleus || "1H"],
    frequencies,
    order,
    include13CDetails: details13C
  });
  const simulation = mode === "dataset" ? hasSimulationJournal(rows) : row?.journalData?.source === "simulation";
  const copy = async () => {
    setCopied("");
    setError("");
    try {
      await copyText(preview.text);
      setCopied("已复制到剪贴板");
      notify?.("期刊格式文本已复制");
    } catch (reason) {
      setError(reason.message);
    }
  };
  return h(
    "div",
    { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (event) => {
      if (event.target === event.currentTarget) onClose();
    } },
    h(
      "section",
      { className: "ib-nmr-form ib-nmr-journal-dialog", role: "dialog", "aria-modal": true, "aria-label": "期刊格式核磁文本", "data-ibm-nmr-journal": true },
      h(
        "header",
        { className: "ib-nmr-journal-head" },
        h(
          "div",
          null,
          h("h3", null, "期刊格式核磁文本"),
          h("p", { className: "ib-muted" }, mode === "dataset" ? `整个数据集 · ${preview.count} 条已登记峰表` : "当前条目")
        ),
        h("button", { className: "ib-act", type: "button", onClick: onClose }, "关闭")
      ),
      simulation ? h("p", { className: "ib-nmr-journal-warning", role: "note" }, "包含模拟谱峰表（source=simulation）。模拟数据不能作为实测数据引用，请核对后再使用。") : null,
      preview.missing ? h("p", { className: "ib-muted" }, `有 ${preview.missing} 条记录未登记峰表，已跳过。`) : null,
      h(
        "div",
        { className: "ib-nmr-journal-config" },
        h(
          "label",
          { className: "ib-field" },
          h("span", null, "溶剂"),
          h("input", {
            value: solvent,
            placeholder: mode === "dataset" ? "留空则使用各条登记溶剂" : "留空则使用条目登记溶剂",
            onChange: (event) => setSolvent(event.target.value)
          })
        ),
        ...config.nuclei.map((nucleus) => h(FrequencyField, {
          key: nucleus,
          nucleus,
          value: frequencies[nucleus] ?? "",
          placeholder: mode === "dataset" && frequencies[nucleus] === "" ? "留空则逐条使用登记频率" : void 0,
          disabled: false,
          onChange: (key2, value) => setFrequencies((old) => ({ ...old, [key2]: value }))
        })),
        h(
          "label",
          { className: "ib-field" },
          h("span", null, "位移排序"),
          h(
            "select",
            { value: order, onChange: (event) => setOrder(event.target.value) },
            h("option", { value: "desc" }, "由高到低（常规）"),
            h("option", { value: "asc" }, "由低到高")
          )
        ),
        config.nuclei.includes("13C") ? h(
          "label",
          { className: "ib-field ib-nmr-journal-check" },
          h("span", null, "13C 细节"),
          h(
            "span",
            null,
            h("input", { type: "checkbox", checked: details13C, onChange: (event) => setDetails13C(event.target.checked) }),
            " 输出多重度/J/积分（默认只列位移）"
          )
        ) : null
      ),
      preview.error ? h("div", { className: "ib-error", role: "alert" }, preview.error) : null,
      h(
        "label",
        { className: "ib-field ib-nmr-journal-preview" },
        h("span", null, "预览（可直接手动选择）"),
        h("textarea", {
          readOnly: true,
          rows: mode === "dataset" ? 10 : 6,
          value: preview.text,
          "aria-label": "期刊格式文本预览"
        })
      ),
      error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
      copied ? h("p", { className: "ib-muted", role: "status" }, copied) : null,
      h(
        "div",
        { className: "ib-form-foot" },
        h("span", { className: "ib-muted" }, "仅格式化已登记峰表；缺失的多重度、J 值或积分不会被推断。"),
        h("button", { className: "ib-act", type: "button", disabled: !preview.text, onClick: () => void copy() }, "复制到剪贴板")
      )
    )
  );
}
function NmrAssistantDialog({ projectId, row, onSubmitTask, onOpenConversation, onClose, notify }) {
  const gate = assistantGate(row, { onSubmitTask, onOpenConversation });
  const preview = journalPreview({ mode: "entry", row, order: "desc" });
  const [question, setQuestion] = (0, import_react14.useState)("请检查这些峰的归属是否合理，是否存在异常峰位、杂峰或积分偏差。");
  const [busy, setBusy] = (0, import_react14.useState)(false);
  const [error, setError] = (0, import_react14.useState)("");
  const send = async () => {
    if (!gate.enabled) {
      setError(gate.reason);
      return;
    }
    setBusy(true);
    setError("");
    const prompt = assistantPrompt({ projectId, row, journalText: preview.text, question });
    try {
      if (gate.mode === "submit") {
        await onSubmitTask(prompt, { taskId: row.id, attempt: row.attempt });
        notify?.("异常峰位问题已发送到条目对话");
      } else {
        await onOpenConversation(gate.sessionId);
        await copyText(prompt);
        notify?.("已打开条目对话并复制问题；当前入口不支持自动发送（A5 待对齐）");
      }
      onClose();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  };
  return h(
    "div",
    { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (event) => {
      if (event.target === event.currentTarget) onClose();
    } },
    h(
      "section",
      { className: "ib-nmr-form ib-nmr-assistant-dialog", role: "dialog", "aria-modal": true, "aria-label": "异常峰位与归属追问", "data-ibm-nmr-journal": true },
      h(
        "header",
        { className: "ib-nmr-journal-head" },
        h(
          "div",
          null,
          h("h3", null, "异常峰位 / 归属追问"),
          h("p", { className: "ib-muted" }, row?.compound?.name || row?.title || row?.id)
        ),
        h("button", { className: "ib-act", type: "button", onClick: onClose }, "关闭")
      ),
      h("p", { className: "ib-muted" }, gate.enabled ? gate.mode === "submit" ? "将发送到该条目已绑定的科研助手对话，并自动提交。" : "将打开该条目对话，并把问题复制到剪贴板；当前入口不能自动发送。" : gate.reason),
      preview.text ? h("label", { className: "ib-field" }, h("span", null, "随问题附带的期刊格式文本"), h("textarea", { readOnly: true, rows: 5, value: preview.text })) : null,
      h(
        "label",
        { className: "ib-field" },
        h("span", null, "疑问"),
        h("textarea", { rows: 5, value: question, disabled: busy || !gate.enabled, onChange: (event) => setQuestion(event.target.value) })
      ),
      error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
      h(
        "div",
        { className: "ib-form-foot" },
        h("span", { className: "ib-muted" }, gate.enabled ? "不会修改条目产物；仅在对话中分析。" : "需要条目已绑定科研助手对话。"),
        h("button", { className: "ib-act", type: "button", disabled: busy || !gate.enabled || !question.trim(), onClick: () => void send() }, busy ? "发送中…" : "发送追问")
      )
    )
  );
}

// client/src/onboarding/nmr-onboarding.js
var import_react15 = require("react");

// client/src/onboarding/state.js
var ONBOARDING_VERSION = 1;
var ONBOARDING_KEY_PREFIX = "ibm-lab-nmr:onboarding:v1";
var ONBOARDING_STATUSES = Object.freeze(["read", "skipped"]);
var fallbackStorage;
function createMemoryStorage() {
  const values = /* @__PURE__ */ new Map();
  return {
    getItem: (key2) => values.has(key2) ? values.get(key2) : null,
    setItem: (key2, value) => {
      values.set(key2, String(value));
    },
    removeItem: (key2) => {
      values.delete(key2);
    }
  };
}
function browserStorage() {
  try {
    const storage = globalThis.localStorage;
    const probe = "__ibm_lab_nmr_onboarding_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    fallbackStorage ||= createMemoryStorage();
    return fallbackStorage;
  }
}
function onboardingKey(projectId) {
  return `${ONBOARDING_KEY_PREFIX}:${String(projectId || "default")}`;
}
function readOnboardingState(storage, projectId) {
  try {
    const raw = storage?.getItem?.(onboardingKey(projectId));
    if (!raw) return { status: "unseen", version: ONBOARDING_VERSION };
    const parsed = JSON.parse(raw);
    if (parsed?.version !== ONBOARDING_VERSION || !ONBOARDING_STATUSES.includes(parsed?.status)) {
      return { status: "unseen", version: ONBOARDING_VERSION };
    }
    return parsed;
  } catch {
    return { status: "unseen", version: ONBOARDING_VERSION };
  }
}
function shouldShowOnboarding(state2) {
  return !state2 || state2.status !== "read" && state2.status !== "skipped";
}
function writeOnboardingState(storage, projectId, status, updatedAt = (/* @__PURE__ */ new Date()).toISOString()) {
  if (!ONBOARDING_STATUSES.includes(status)) throw new Error("指引状态只能是 read 或 skipped");
  try {
    storage?.setItem?.(onboardingKey(projectId), JSON.stringify({
      version: ONBOARDING_VERSION,
      status,
      updatedAt
    }));
    return true;
  } catch {
    return false;
  }
}
function phaseSecondStep(phase) {
  if (phase === "ready") {
    return {
      tone: "ok",
      body: "显示本机 Mnova 连接状态，点击可测试桥接或重新检测。"
    };
  }
  if (phase === "partial") {
    return {
      tone: "warning",
      body: "显示本机 Mnova 连接状态（当前部分能力受限），点击可查看详情或重新检测。"
    };
  }
  if (phase === "degraded") {
    return {
      tone: "warning",
      body: "当前未检测到 Mnova 或桥接，点击可查看诊断并跳转到安装配置指引。"
    };
  }
  return {
    tone: "info",
    body: "显示本机 Mnova 连接状态，点击可查看诊断、测试桥接或重新检测。"
  };
}
function onboardingSteps({ phase = "unknown" } = {}) {
  const second = phaseSecondStep(phase);
  return [
    {
      key: "import",
      target: '[data-nmr-guide="new"]',
      fallbackTarget: '[data-nmr-guide="catalog"]',
      placement: "bottom",
      title: "新建核磁条目",
      tone: "info",
      body: "点击上传 FID / .mnova 与分子结构式，或直接拖拽文件到列表即可创建条目。"
    },
    {
      key: "process",
      target: '[data-nmr-guide="mnova"]',
      fallbackTarget: '[data-nmr-guide="catalog"]',
      placement: "bottom",
      title: "Mnova 连接与诊断",
      tone: second.tone,
      body: second.body
    },
    {
      key: "simulation",
      target: '[data-nmr-guide="detail"]',
      fallbackTarget: '[data-nmr-guide="catalog"]',
      placement: "left",
      title: "核磁详情与预览",
      tone: "info",
      body: "选中条目后在此查看结构预览、标峰谱图与任务进度，右上角可一键打开本地文件夹。"
    },
    {
      key: "journal",
      target: '[data-nmr-guide="actions"]',
      fallbackTarget: '[data-nmr-guide="catalog"]',
      placement: "left",
      title: "快捷操作",
      tone: "info",
      body: "一键用 Mnova 打开原始/标峰文件、生成模拟谱、预览标峰报告或复制期刊格式文本。"
    }
  ];
}
function computeNmrGuideLayout(targetRect, viewport = { width: 1280, height: 800 }, popover = { width: 368, height: 220 }, preferred = "bottom") {
  const margin = 16;
  const gap = 14;
  const vw = Math.max(320, Number(viewport?.width) || 1280);
  const vh = Math.max(320, Number(viewport?.height) || 800);
  const pw = Math.min(Number(popover?.width) || 368, vw - margin * 2);
  const ph = Math.min(Number(popover?.height) || 220, vh - margin * 2);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  if (!targetRect) {
    return { centered: true, top: Math.round((vh - ph) / 2), left: Math.round((vw - pw) / 2) };
  }
  const candidates = {
    bottom: { top: targetRect.top + targetRect.height + gap, left: targetRect.left + (targetRect.width - pw) / 2, fits: targetRect.top + targetRect.height + gap + ph + margin <= vh },
    top: { top: targetRect.top - gap - ph, left: targetRect.left + (targetRect.width - pw) / 2, fits: targetRect.top - gap - ph >= margin },
    left: { top: targetRect.top + (targetRect.height - ph) / 2, left: targetRect.left - gap - pw, fits: targetRect.left - gap - pw >= margin },
    right: { top: targetRect.top + (targetRect.height - ph) / 2, left: targetRect.left + targetRect.width + gap, fits: targetRect.left + targetRect.width + gap + pw + margin <= vw }
  };
  const order = [preferred, "bottom", "left", "top", "right"].filter((k, i, a) => candidates[k] && a.indexOf(k) === i);
  const chosen = order.map((k) => candidates[k]).find((item) => item.fits) || candidates[order[0]];
  return {
    centered: false,
    top: Math.round(clamp(chosen.top, margin, vh - ph - margin)),
    left: Math.round(clamp(chosen.left, margin, vw - pw - margin))
  };
}
function clampOnboardingIndex(index, total) {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.max(0, Math.min(Math.trunc(index), total - 1));
}

// client/src/onboarding/nmr-onboarding.js
function findVisibleElement(selector) {
  if (!selector || typeof document?.querySelector !== "function") return null;
  const element = document.querySelector(selector);
  if (!element || typeof element.getBoundingClientRect !== "function") return null;
  const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
  if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return element;
}
function measureStep(step) {
  const element = findVisibleElement(step?.target) || (step?.fallbackTarget ? findVisibleElement(step.fallbackTarget) : null);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  const pad = 6;
  return {
    element,
    rect: { top: Math.max(4, rect.top - pad), left: Math.max(4, rect.left - pad), width: rect.width + pad * 2, height: rect.height + pad * 2 }
  };
}
function NmrOnboarding({ mnova, help = false, onClose }) {
  const steps = (0, import_react15.useMemo)(
    () => onboardingSteps({ phase: mnova?.phase, guidance: mnova?.guidance }),
    [mnova?.phase, mnova?.guidance]
  );
  const [index, setIndex] = (0, import_react15.useState)(0);
  const [targetRect, setTargetRect] = (0, import_react15.useState)(null);
  const [viewport, setViewport] = (0, import_react15.useState)(() => ({
    width: typeof window === "undefined" ? 1280 : window.innerWidth,
    height: typeof window === "undefined" ? 800 : window.innerHeight
  }));
  const [popoverSize, setPopoverSize] = (0, import_react15.useState)({ width: 368, height: 220 });
  const cardRef = (0, import_react15.useRef)(null);
  const current = clampOnboardingIndex(index, steps.length);
  const step = steps[current];
  const isLast = current === steps.length - 1;
  const finish = (0, import_react15.useCallback)(() => {
    onClose?.("read");
  }, [onClose]);
  const skip = (0, import_react15.useCallback)(() => {
    onClose?.("skipped");
  }, [onClose]);
  const next = (0, import_react15.useCallback)(() => {
    if (isLast) finish();
    else setIndex((value) => clampOnboardingIndex(value + 1, steps.length));
  }, [finish, isLast, steps.length]);
  const previous = (0, import_react15.useCallback)(() => {
    setIndex((value) => clampOnboardingIndex(value - 1, steps.length));
  }, [steps.length]);
  const syncPosition = (0, import_react15.useCallback)((shouldScroll = false) => {
    if (!step) return;
    const measured = measureStep(step);
    if (shouldScroll && measured?.element && typeof measured.element.scrollIntoView === "function") {
      try {
        measured.element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      } catch {
        measured.element.scrollIntoView();
      }
    }
    const after = shouldScroll ? measureStep(step) : measured;
    setTargetRect(after ? after.rect : null);
    if (typeof window !== "undefined") setViewport({ width: window.innerWidth, height: window.innerHeight });
    if (cardRef.current) {
      const box = cardRef.current.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) setPopoverSize({ width: box.width, height: box.height });
    }
  }, [step]);
  (0, import_react15.useEffect)(() => {
    syncPosition(true);
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => syncPosition(false));
    };
    const settle = setTimeout(() => syncPosition(false), 220);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [step, syncPosition]);
  (0, import_react15.useEffect)(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        skip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        event.stopImmediatePropagation();
        next();
      } else if (event.key === "ArrowLeft" && current > 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
        previous();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [current, next, previous, skip]);
  (0, import_react15.useEffect)(() => {
    if (cardRef.current && typeof cardRef.current.focus === "function") {
      cardRef.current.focus({ preventScroll: true });
    }
  }, [current]);
  if (!step) return null;
  const layout = computeNmrGuideLayout(targetRect, viewport, popoverSize, step.placement);
  return h(
    "div",
    {
      className: "ib-nmr-guide-layer",
      "data-ibm-nmr-onboarding": true,
      "data-step": step.key
    },
    targetRect ? h("div", {
      className: "ib-nmr-guide-spotlight",
      style: { top: `${targetRect.top}px`, left: `${targetRect.left}px`, width: `${targetRect.width}px`, height: `${targetRect.height}px` },
      "aria-hidden": true
    }) : h("div", { className: "ib-nmr-guide-backdrop", onClick: () => help ? onClose?.(null) : skip(), "aria-hidden": true }),
    h(
      "section",
      {
        ref: cardRef,
        className: "ib-nmr-guide-card",
        role: "dialog",
        "aria-modal": true,
        "aria-label": "核磁解析新手指引",
        tabIndex: -1,
        style: { top: `${layout.top}px`, left: `${layout.left}px` }
      },
      h(
        "div",
        { className: "ib-nmr-guide-head" },
        h("span", { className: "ib-nmr-guide-badge" }, "新手指引 · 核磁解析"),
        h(
          "div",
          { className: "ib-nmr-guide-head-right" },
          h("span", { className: "ib-nmr-guide-count" }, `${current + 1} / ${steps.length}`),
          h("button", { type: "button", className: "ib-nmr-guide-close", "aria-label": "关闭指引", onClick: () => help ? onClose?.(null) : skip() }, "×")
        )
      ),
      h("h4", { className: "ib-nmr-guide-title" }, step.title),
      h("p", { className: "ib-nmr-guide-body" }, step.body),
      step.hint ? h("p", { className: "ib-nmr-guide-hint" }, step.hint) : null,
      h(
        "div",
        { className: "ib-nmr-guide-dots", "aria-hidden": true },
        steps.map((item, idx) => h("span", { key: item.key, className: "ib-nmr-guide-dot", "data-active": idx === current ? "true" : void 0 }))
      ),
      h(
        "div",
        { className: "ib-nmr-guide-foot" },
        h("button", { type: "button", className: "ib-nmr-guide-skip", onClick: skip }, "跳过指引"),
        h(
          "div",
          { className: "ib-nmr-guide-actions" },
          current > 0 ? h("button", { type: "button", className: "ib-nmr-guide-btn", onClick: previous }, "上一步") : null,
          h("button", { type: "button", className: "ib-nmr-guide-btn", "data-primary": "true", onClick: next }, isLast ? "完成" : "下一步")
        )
      )
    )
  );
}

// client/src/components-nmr.js
var dataDrag = (event) => Array.from(event.dataTransfer?.types || []).includes("Files");
var artifactUrl = (projectId, row, slot) => `/api/lab-artifacts?kind=characterization&projectId=${encodeURIComponent(projectId)}&taskId=${encodeURIComponent(row.id)}&slot=${slot}`;
var entryDate = (row) => String(row.date || row.createdAt || "").slice(0, 10);
var miniIcon = (kind) => h(
  "svg",
  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
  kind === "simulation" ? h("path", { d: "M3 19h18M5 17h3l2-9 2 9h2l1-5 1 5h3M17 3v4M15 5h4" }) : kind === "journal" ? h("path", { d: "M6 3h9l3 3v15H6V3Zm3 5h6M9 12h6M9 16h4" }) : kind === "ask" ? h("path", { d: "M12 3a8 8 0 0 0-8 8c0 2.3 1 4.3 2.6 5.7L6 21l4.1-1.3c.6.1 1.2.2 1.9.2a8 8 0 1 0 0-16Zm0 12.2v.1M12 7.8a2.6 2.6 0 0 1 1.6 4.6c-.7.6-1.6 1-1.6 2" }) : kind === "structure" ? h("path", { d: "m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 3 5 3v6l-5 3-5-3V9l5-3Z" }) : kind === "folder" ? h("path", { d: "M3 7V5h6l2 2h10v12H3V7Zm0 3h18" }) : h("path", { d: kind === "raw" ? "M3 4v16h18M6 15h3l2-8 3 10 2-6h4" : "M3 4v16h18M6 15h3l2-8 3 10 2-6h4M15 4l2 2 4-4" })
);
function NmrStructure({ row, projectId, call, large = false }) {
  const [preview, setPreview] = (0, import_react16.useState)({ loading: true });
  (0, import_react16.useEffect)(() => {
    let alive = true;
    setPreview({ loading: true });
    const work = async () => {
      const source = await call("characterization_nmr_structure", { request: { projectId, taskId: row.id } });
      if (!source.source && !source.image) {
        if (alive) setPreview({ message: source.message || "结构待补充" });
        return;
      }
      if (source.image) {
        if (alive) setPreview({ image: source.image });
        return;
      }
      const image = await ketcherRenderSmiles(source.source, { natural: true, preserveFormat: true });
      if (alive) setPreview(image ? { image } : { message: "结构预览失败，可重新打开或补充 MOL / SMILES" });
    };
    void work().catch((error) => {
      if (alive) setPreview({ message: error.message });
    });
    return () => {
      alive = false;
    };
  }, [call, projectId, row.id, row.structurePath, row.structureSha256, row.compound?.smiles]);
  return h("div", { className: "ib-nmr-molecule", "data-large": large || void 0, "data-state": preview.loading ? "loading" : preview.image ? "loaded" : "missing" }, preview.image ? h("img", { src: preview.image, alt: row.compound?.name || row.title || "输入结构式" }) : preview.loading ? h(SpinSvg, null) : h("span", null, preview.message));
}
function NmrSpectrumPreview({ row, projectId, large = false }) {
  const [state2, setState] = (0, import_react16.useState)({ loading: false, kind: "empty", url: "", message: "" });
  const hasSpectrum = Boolean(row?.artifacts?.spectrum || row?.spectrumPath);
  const hasReport = Boolean(row?.artifacts?.report || row?.reportPath);
  const version = encodeURIComponent(row?.updatedAt || row?.artifacts?.spectrum?.sha256 || row?.artifacts?.report?.sha256 || "current");
  (0, import_react16.useEffect)(() => {
    let alive = true;
    const controller = new AbortController();
    if (!hasSpectrum) {
      setState({ loading: false, kind: hasReport ? "missing" : "empty", url: "", message: hasReport ? "当前条目未归档标峰谱图，可点击下方「标峰报告预览」查看分析报告。" : "" });
      return () => {
        controller.abort();
      };
    }
    const spectrumPreviewUrl = artifactUrl(projectId, row, "spectrum-preview") + "&v=" + version;
    setState({ loading: true, kind: "loading", url: "", message: "" });
    const probe = async () => {
      let kind = "";
      try {
        const response = await fetch(spectrumPreviewUrl, { method: "GET", cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const mime = String(response.headers.get("content-type") || "").toLowerCase();
          if (mime.startsWith("image/")) kind = "image";
          else if (mime.startsWith("application/pdf")) kind = "pdf";
        }
      } catch {
      }
      if (!alive) return;
      if (kind) setState({ loading: false, kind, url: spectrumPreviewUrl, message: "" });
      else if (hasReport) setState({ loading: false, kind: "missing", url: "", message: "未找到标峰谱图预览文件，可点击下方「标峰报告预览」查看分析报告。" });
      else setState({ loading: false, kind: "mnova-only", url: "", message: "" });
    };
    void probe();
    return () => {
      alive = false;
      controller.abort();
    };
  }, [projectId, row?.id, hasSpectrum, hasReport, version]);
  if (state2.loading) return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "loading" }, h(SpinSvg, null), h("span", null, "正在加载标峰谱图预览…"));
  if (state2.kind === "image") return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "loaded" }, h("img", { src: state2.url, alt: "标峰后核磁谱图" }));
  if (state2.kind === "pdf") return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "loaded" }, h("iframe", { title: "标峰后核磁谱图预览", src: state2.url + "#toolbar=0&navpanes=0&view=FitH" }));
  if (state2.kind === "missing") return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "empty" }, h("span", null, state2.message));
  if (state2.kind === "mnova-only") return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "empty" }, h("span", null, "标峰后 .mnova 已归档，可点击下方按钮在 Mnova 中打开查看。"));
  return h("div", { className: "ib-nmr-spectrum-preview", "data-large": large || void 0, "data-state": "empty" }, h("span", null, "完成核磁分析后，将在此显示标峰谱图与报告预览。"));
}
function MnovaDiagnosticButton({ mnova }) {
  const meta = mnovaDiagnosticMeta(mnova);
  const guide = mnovaGuideLink(mnova);
  const [open, setOpen] = (0, import_react16.useState)(false);
  const wrapRef = (0, import_react16.useRef)(null);
  const autoOpenedRef = (0, import_react16.useRef)(false);
  (0, import_react16.useEffect)(() => {
    if (meta.hasProblem) {
      if (!autoOpenedRef.current) {
        autoOpenedRef.current = true;
        setOpen(true);
      }
    } else if (mnova.phase === "ready") {
      autoOpenedRef.current = false;
      setOpen(false);
    }
  }, [meta.hasProblem, mnova.phase]);
  (0, import_react16.useEffect)(() => {
    if (!open) return;
    const onDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const installed = mnova.report?.mnova?.installed;
  const version = mnova.report?.mnova?.version;
  const statusLabel = mnova.loading && !mnova.report ? "检测中" : mnova.phase === "ready" ? "已就绪" : installed === false ? "未安装" : meta.hasProblem ? "连接异常" : "部分可用";
  const latencyText = typeof mnova.latencyMs === "number" ? `${mnova.latencyMs} ms` : "—";
  return h(
    "div",
    { ref: wrapRef, className: "ib-nmr-diag-wrap", "data-state": mnova.phase, "data-ibm-nmr-mnova-status": true, "data-nmr-guide": "mnova" },
    h("button", { type: "button", className: "ib-btn ib-nmr-diag-btn", "data-tone": meta.tone, "aria-expanded": open, title: mnova.banner, onClick: () => setOpen((v) => !v) }, meta.label),
    open ? h(
      "div",
      { className: "ib-nmr-diag-popover", role: "dialog", "aria-label": "Mnova 连接诊断" },
      h(
        "div",
        { className: "ib-nmr-diag-head" },
        h("b", null, "Mnova 连接诊断"),
        h("button", { type: "button", className: "ib-nmr-diag-close", "aria-label": "关闭", onClick: () => setOpen(false) }, "×")
      ),
      h("p", { className: "ib-nmr-diag-detail" }, "状态：" + statusLabel + (version ? " · " + version : "")),
      h("p", { className: "ib-nmr-diag-detail" }, "延时：" + latencyText),
      installed === false ? h("p", { className: "ib-nmr-diag-detail" }, "未检测到 Mnova，请先前往安装指引。") : null,
      mnova.error || mnova.report?.bridge?.error ? h("p", { className: "ib-nmr-diag-detail", role: "status" }, mnova.error || mnova.report?.bridge?.error) : null,
      h(
        "div",
        { className: "ib-nmr-diag-actions" },
        installed === false ? guide.visible ? h("button", { type: "button", className: "ib-btn", "data-primary": "true", onClick: () => {
          if (typeof openExternalUrl === "function") void openExternalUrl(guide.url);
          else window.open(guide.url, "_blank", "noopener,noreferrer");
        } }, "前往安装指引 ↗") : null : h("button", { type: "button", className: "ib-btn", "data-primary": meta.hasProblem ? "true" : void 0, disabled: mnova.testing, onClick: () => void mnova.testBridge() }, mnova.testing ? "检测中…" : meta.hasProblem ? "一键修复检测" : "测试桥接"),
        h("button", { type: "button", className: "ib-btn", disabled: mnova.loading, onClick: () => void mnova.refresh() }, mnova.loading ? "检测中…" : "重新检测"),
        installed !== false && meta.hasProblem && guide.visible ? h("button", { type: "button", className: "ib-btn", onClick: () => {
          if (typeof openExternalUrl === "function") void openExternalUrl(guide.url);
          else window.open(guide.url, "_blank", "noopener,noreferrer");
        } }, "安装指引 ↗") : null
      )
    ) : null
  );
}
function NmrPanel({ projectId, call, onSubmitTask, onOpenConversation, onChanged, nmrRows = [], headerTarget = null, active = true }) {
  const mnova = useMnovaStatus();
  const progress = useNmrProgress(projectId);
  const [simulation, setSimulation] = (0, import_react16.useState)(false);
  const [deleteRow, setDeleteRow] = (0, import_react16.useState)(null);
  const [deleteMode, setDeleteMode] = (0, import_react16.useState)("all");
  const [journal, setJournal] = (0, import_react16.useState)(null);
  const [assistant, setAssistant] = (0, import_react16.useState)(null);
  const [onboardingStorage] = (0, import_react16.useState)(() => browserStorage());
  const [onboarding, setOnboarding] = (0, import_react16.useState)(null);
  const [tasks, setTasks] = (0, import_react16.useState)([]), [deletedIds, setDeletedIds] = (0, import_react16.useState)(() => /* @__PURE__ */ new Set()), [error, setError] = (0, import_react16.useState)(""), [notice, setNotice] = (0, import_react16.useState)(""), [loading, setLoading] = (0, import_react16.useState)(true), [selectedId, setSelectedId] = (0, import_react16.useState)(null);
  const [form, setForm] = (0, import_react16.useState)(null), [preview, setPreview] = (0, import_react16.useState)(null), [drawing, setDrawing] = (0, import_react16.useState)(false), [busy, setBusy] = (0, import_react16.useState)(false), [busyLabel, setBusyLabel] = (0, import_react16.useState)(""), [dragging, setDragging] = (0, import_react16.useState)(false), [menu, setMenu] = (0, import_react16.useState)(null);
  const lock = (0, import_react16.useRef)(false), dragDepth = (0, import_react16.useRef)(0);
  const closeMenu = (0, import_react16.useCallback)(() => setMenu(null), []);
  const refresh = (0, import_react16.useCallback)(async () => {
    const result = await call("characterization_list", { request: { projectId } });
    setTasks((result.tasks || []).filter((row) => row.kind === "nmr"));
    setLoading(false);
  }, [call, projectId]);
  (0, import_react16.useEffect)(() => {
    let alive = true, timer;
    const poll = async () => {
      try {
        const result = await call("characterization_list", { request: { projectId } });
        if (alive) {
          setTasks((result.tasks || []).filter((row) => row.kind === "nmr"));
          setLoading(false);
        }
      } catch (reason) {
        if (alive) {
          setError(reason.message);
          setLoading(false);
        }
      } finally {
        if (alive) timer = setTimeout(poll, 1500);
      }
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [projectId, call]);
  (0, import_react16.useEffect)(() => {
    setForm(null);
    setPreview(null);
    setMenu(null);
    setDeleteRow(null);
    setJournal(null);
    setAssistant(null);
    setSelectedId(null);
    setDeletedIds(/* @__PURE__ */ new Set());
  }, [projectId]);
  (0, import_react16.useEffect)(() => {
    if (!projectId || !active) {
      setOnboarding(null);
      return;
    }
    setOnboarding(shouldShowOnboarding(readOnboardingState(onboardingStorage, projectId)) ? { help: false } : null);
  }, [projectId, onboardingStorage, active]);
  const closeOnboarding = (status) => {
    if (status) writeOnboardingState(onboardingStorage, projectId, status);
    setOnboarding(null);
  };
  const run = async (work, label = "") => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setBusyLabel(label);
    setError("");
    try {
      await work();
    } catch (reason) {
      setError(reason.message);
    } finally {
      lock.current = false;
      setBusy(false);
      setBusyLabel("");
    }
  };
  const upload = async (file) => {
    if (!file.size || file.size > 25 * 1024 * 1024) throw Error("文件为空或超过 25 MB");
    const result = await call("project_file_upload", { request: { projectId, name: file.name, base64: await fileToBase64(file) } });
    const path = result.file?.sourcePath || result.file?.path;
    if (!path) throw Error("上传结果未返回文件路径");
    return path;
  };
  const newForm = (row) => ({ id: row?.id || "nmr-" + crypto.randomUUID(), existing: !!row, dataFile: null, structureFile: null, title: row?.compound?.name || row?.title || "", inputPath: row?.inputPath || "", structurePath: row?.structurePath || "", compoundName: row?.compound?.name || "", smiles: row?.compound?.smiles || "", formula: row?.compound?.formula || "", casNumber: row?.compound?.casNumber || "", nucleus: row?.nucleus || "1H", deuteratedSolvent: row?.deuteratedSolvent || "", instructions: row?.instructions || "按输入结构完成 Mnova 核磁标峰，保存标峰后的可编辑核磁文件与分析报告。" });
  const save = async (value) => call("characterization_nmr_save", { request: { projectId, taskId: value.id, title: value.title || value.compoundName, inputPath: value.inputPath || void 0, structurePath: value.structurePath || void 0, compound: { name: value.compoundName || value.title, smiles: value.smiles, formula: value.formula, casNumber: value.casNumber }, nucleus: value.nucleus, deuteratedSolvent: value.deuteratedSolvent, instructions: value.instructions } });
  const start = async (row) => {
    if (!mnova.canUseMnova) throw Error("未检测到 Mnova 或 Python 桥接；请先按面板提示安装/配置，再开始分析");
    const result = await call("characterization_nmr_start", { request: { projectId, taskId: row.id } });
    await refresh();
    try {
      await onSubmitTask(result.prompt, { taskId: row.id, attempt: result.task.attempt });
    } catch (reason) {
      await call("characterization_dispatch_failed", { request: { projectId, taskId: row.id, attempt: result.task.attempt, error: reason.message } });
      await refresh();
      throw reason;
    }
  };
  const startSimulation = async (row, parameters) => {
    setSimulation(false);
    if (!mnova.canUseMnova) {
      setError("当前未检测到 Mnova：模拟设置可调整，但生成合成 FID 与自动标峰需要 Mnova。");
      return;
    }
    await run(async () => {
      const result = await call("characterization_nmr_simulation_start", { request: { projectId, taskId: row.id, parameters } });
      await refresh();
      try {
        await onSubmitTask(result.prompt);
      } catch (reason) {
        await call("characterization_nmr_simulation_dispatch_failed", { request: { projectId, taskId: row.id, jobId: result.job.id, error: reason.message } });
        await refresh();
        throw reason;
      }
    }, "提交结构式模拟谱");
  };
  const ingest = (filesPromise, target, slot) => {
    if (lock.current) {
      void Promise.resolve(filesPromise).catch(() => {
      });
      return;
    }
    return run(async () => {
      const files = Array.from(await filesPromise), data = files.filter((file) => isNmrData(file.name)), structures = files.filter((file) => isNmrStructure(file.name));
      if (!files.length) return;
      if (slot === "data" && (files.length !== 1 || data.length !== 1)) throw Error("核磁原始数据区域请选择一个 FID ZIP、Mnova、JCAMP 文件或拖入完整 FID 文件夹");
      if (slot === "structure" && (files.length !== 1 || structures.length !== 1)) throw Error("分子结构式区域请选择一个 MOL、SDF、CDXML 等结构文件或 PNG/JPG 等结构图片，或点击绘制");
      if (data.length + structures.length !== files.length) throw Error("请拖入 FID 目录/ZIP、Mnova、JCAMP 或结构文件/图片");
      if (data.length > 1 || structures.length > 1) throw Error("一次导入一组核磁数据与对应结构；请分别导入多组数据，避免结构配错");
      const value = target?.compoundName !== void 0 ? { ...target } : newForm(target);
      value.title ||= (data[0] || structures[0]).name.replace(/\.[^.]+$/, "");
      if (data[0]) {
        value.dataFile = data[0];
        value.inputPath = "";
      }
      if (structures[0]) {
        value.structureFile = structures[0];
        value.structurePath = "";
        value.smiles = "";
      }
      setForm(value);
    }, "导入 FID/.mnova 与结构文件");
  };
  const field = (key2, label) => h("label", { className: "ib-field" }, h("span", null, label), h("input", { value: form[key2], disabled: busy, onChange: (event) => setForm((old) => ({ ...old, [key2]: event.target.value })) }));
  const dataReady = !!(form?.dataFile || form?.inputPath), structureReady = !!(form?.structureFile || form?.structurePath || form?.smiles.trim());
  const saveForm = () => run(async () => {
    if (!structureReady) throw Error("请先选择分子结构式");
    const value = { ...form };
    if (value.dataFile) value.inputPath = await upload(value.dataFile);
    if (value.structureFile) value.structurePath = await upload(value.structureFile);
    await save(value);
    setForm(null);
    await refresh();
  }, "上传并登记核磁输入");
  const selectedName = (file, path) => file?.name || path?.split(/[\\/]/).at(-1) || "";
  const openMnova = (row, slot) => run(async () => {
    if (!mnova.canUseMnova) throw Error("未检测到 Mnova 或 Python 桥接；请先按面板提示安装/配置");
    const result = await nativeArtifact("openMnova", { url: artifactUrl(projectId, row, slot) }) || await call("characterization_nmr_open", { request: { projectId, taskId: row.id, slot } });
    if (!result) throw Error("无法在 Mnova 中打开核磁文件");
    setNotice("已在 Mnova 中打开" + (slot === "raw" ? "输入核磁文件" : slot === "simulation" ? "模拟谱文件" : "标峰后的核磁文件"));
  }, "打开 Mnova 文件");
  const openFolder = (row) => run(async () => {
    const result = await nativeArtifact("openNmrFolder", { url: artifactUrl(projectId, row, "folder") }) || await call("characterization_nmr_open_folder", { request: { projectId, taskId: row.id } });
    if (!result) throw Error("无法打开条目文件夹");
  }, "打开条目文件夹");
  const remove = (ids, mode = "all") => {
    const row = rows.find((row2) => row2.id === ids[0]);
    if (row) {
      setDeleteMode(mode);
      setDeleteRow(row);
    }
  };
  const confirmRemove = (deleteFiles) => void run(async () => {
    const targetId = deleteRow.id;
    const result = await call("characterization_remove", { request: { projectId, taskId: targetId, kind: "nmr", deleteFiles, mode: deleteMode } });
    setDeleteRow(null);
    if (deleteMode !== "outputs") {
      setDeletedIds((old) => {
        const next = new Set(old);
        next.add(targetId);
        return next;
      });
      setTasks((old) => old.filter((row) => row.id !== targetId));
      setSelectedId((old) => old === targetId ? null : old);
    }
    await refresh();
    void onChanged?.({ quiet: true });
    setNotice((deleteMode === "outputs" ? "所选产出文件已删除，条目已保留。" : "条目及其登记文件已删除。") + (result.removed?.missingFiles?.length ? ` ${result.removed.missingFiles.length} 个文件原本不存在。` : ""));
  }, "删除核磁条目");
  const rows = [...tasks, ...nmrRows.filter((row) => !deletedIds.has(row.id) && !tasks.some((task) => task.id === row.id)).map((row) => ({ ...row, status: row.status === "prepared" ? "completed" : row.status, artifacts: { spectrum: row.spectrumPath ? { path: row.spectrumPath } : void 0, report: row.reportPath ? { path: row.reportPath } : void 0 } }))];
  const exportRows = journalRows(rows);
  const progressRow = (entry) => rows.find((row) => row.id === entry.refs?.taskId);
  const cancelProgress = (entry) => {
    const row = progressRow(entry);
    if (!row) return;
    return run(async () => {
      await cancelNmrProgress(projectId, entry, row.attempt);
      await Promise.all([refresh(), progress.refresh()]);
    }, "停止核磁任务");
  };
  const retryProgress = (entry) => {
    const row = progressRow(entry);
    if (!row) return;
    if (entry.kind === "nmr-simulation") {
      if (row.simulationJob?.parameters) return startSimulation(row, row.simulationJob.parameters);
      setSimulation(row);
      return;
    }
    if (row.status === "failed") return run(() => start(row), "重试核磁分析");
  };
  const stageFor = (taskId) => progress.tasks.find((entry) => entry.kind === "nmr-task" && entry.refs?.taskId === taskId)?.stage?.label;
  const statusLabelOf = (row) => row.status === "completed" ? "已完成" : row.status === "draft" ? "待补全" : row.status === "failed" ? "失败" : ["queued", "running"].includes(row.status) ? stageFor(row.id) || "正在分析" : row.status;
  const openStructure = (row) => {
    if (!row.structurePath && !row.compound?.smiles && row.status === "draft") setForm(newForm(row));
    else setPreview({ row, kind: "structure" });
  };
  const detailAction = (label, icon2, ready, onClick, disabled = false, title = label) => h("button", { type: "button", className: "ib-nmr-detail-btn", "data-ready": ready ? "true" : "false", disabled: disabled || busy, title, onClick }, icon2, h("span", null, label));
  const selectedRow = rows.find((row) => row.id === selectedId) || rows[0] || null;
  const selectedProgressEntries = selectedRow ? progressEntriesForTask(progress.snapshot, selectedRow.id) : [];
  const unassociatedProgress = unassociatedProgressEntries(progress.snapshot, rows.map((row) => row.id));
  const toolbarActions = h(
    "span",
    { className: "ib-nmr-main-actions ib-md3" },
    h(MnovaDiagnosticButton, { mnova }),
    h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-tonal", disabled: busy, onClick: () => setOnboarding({ help: true }) }, "新手指引"),
    h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-filled", "data-primary": "true", "data-nmr-guide": "new", disabled: busy, onClick: () => setForm(newForm()) }, "＋ 新建条目")
  );
  const detailNode = selectedRow ? h(
    "aside",
    { className: "ib-nmr-detail", "aria-label": "核磁详情", "data-nmr-guide": "detail" },
    h(
      "div",
      { className: "ib-nmr-detail-head" },
      h("h2", null, "核磁详情"),
      h(
        "div",
        { className: "ib-nmr-detail-head-right" },
        h("span", { className: "ib-nmr-status-chip", "data-status": selectedRow.status }, statusLabelOf(selectedRow)),
        h("button", { type: "button", className: "ib-nmr-head-folder-btn", disabled: busy, title: "打开条目文件夹", "aria-label": "打开条目文件夹", onClick: () => void openFolder(selectedRow) }, miniIcon("folder"))
      )
    ),
    h(
      "div",
      { className: "ib-nmr-detail-lead" },
      h("h3", null, selectedRow.compound?.name || selectedRow.title || selectedRow.name),
      h(
        "div",
        { className: "ib-nmr-detail-meta" },
        selectedRow.compound?.formula ? h("span", null, selectedRow.compound.formula) : null,
        selectedRow.compound?.casNumber ? h("span", null, "CAS " + selectedRow.compound.casNumber) : null,
        selectedRow.nucleus ? h("span", null, selectedRow.nucleus) : null,
        selectedRow.deuteratedSolvent ? h("span", null, selectedRow.deuteratedSolvent) : null,
        h("time", { dateTime: entryDate(selectedRow) || void 0 }, entryDate(selectedRow) ? "日期：" + entryDate(selectedRow) : "日期未记录")
      ),
      selectedRow.assessment?.summary ? h("p", { className: "ib-nmr-detail-summary" }, selectedRow.assessment.summary) : null,
      selectedRow.error ? h("div", { className: "ib-error", role: "alert" }, selectedRow.error) : null,
      selectedRow.simulationJob?.status === "failed" ? h("div", { className: "ib-error", role: "alert" }, "模拟失败：" + selectedRow.simulationJob.error) : null,
      selectedRow.simulationJob?.status === "cancelled" ? h("p", { className: "ib-muted" }, "模拟谱已取消，可在下方进度中重试") : null,
      selectedRow.simulationJob?.status === "completed" && (selectedRow.simulationJob.assignmentSummary?.unresolved || selectedRow.simulationJob.assignmentSummary?.unmatched) ? h("p", { className: "ib-muted" }, `模拟谱部分标注：${selectedRow.simulationJob.assignmentSummary.assigned} 处已标，${selectedRow.simulationJob.assignmentSummary.unresolved} 个峰及 ${selectedRow.simulationJob.assignmentSummary.unmatched} 个环境待确认`) : null
    ),
    h(NmrProgressTray, { entries: selectedProgressEntries.length ? selectedProgressEntries : unassociatedProgress, variant: "detail", title: "任务进度", error: progress.error, local: busy && busyLabel ? { title: busyLabel, subtitle: "面板操作", stage: "执行中" } : void 0, onCancel: cancelProgress, onRetry: retryProgress, onOpenConversation, busy }),
    ["draft", "failed", "queued", "running"].includes(selectedRow.status) ? h("button", {
      type: "button",
      className: "ib-nmr-analysis ib-nmr-detail-primary",
      "data-active": ["queued", "running"].includes(selectedRow.status) ? "true" : "false",
      disabled: busy || !["queued", "running"].includes(selectedRow.status) && !mnova.canUseMnova,
      title: ["queued", "running"].includes(selectedRow.status) ? "单击终止分析" : mnova.canUseMnova ? "开始分析" : "未检测到 Mnova，无法开始分析",
      onClick: () => void run(async () => {
        if (["queued", "running"].includes(selectedRow.status)) {
          await cancelNmrProgress(projectId, { kind: "nmr-task", refs: { taskId: selectedRow.id } }, selectedRow.attempt);
          await refresh();
          await progress.refresh();
        } else if (!selectedRow.inputPath || !selectedRow.structurePath && !selectedRow.compound?.smiles) setForm(newForm(selectedRow));
        else await start(selectedRow);
      }, ["queued", "running"].includes(selectedRow.status) ? "停止核磁分析" : "启动核磁分析")
    }, ["queued", "running"].includes(selectedRow.status) ? h(SpinSvg, null) : null, ["queued", "running"].includes(selectedRow.status) ? stageFor(selectedRow.id) || "正在分析（点击停止）" : "开始核磁分析") : null,
    h(
      "div",
      { className: "ib-nmr-detail-section" },
      h(
        "div",
        { className: "ib-nmr-detail-section-head" },
        h("b", null, "结构预览"),
        h("button", { type: "button", className: "ib-nmr-mini-link", onClick: () => openStructure(selectedRow) }, !selectedRow.structurePath && !selectedRow.compound?.smiles && selectedRow.status === "draft" ? "补充结构" : "放大查看")
      ),
      h("div", { className: "ib-nmr-detail-card", onClick: () => openStructure(selectedRow) }, h(NmrStructure, { row: selectedRow, projectId, call }))
    ),
    h(
      "div",
      { className: "ib-nmr-detail-section" },
      h(
        "div",
        { className: "ib-nmr-detail-section-head" },
        h("b", null, "标峰谱图预览"),
        selectedRow.artifacts?.spectrum ? h("button", { type: "button", className: "ib-nmr-mini-link", onClick: () => setPreview({ row: selectedRow, kind: "spectrum" }) }, "放大查看") : null
      ),
      h(NmrSpectrumPreview, { row: selectedRow, projectId })
    ),
    h(
      "div",
      { className: "ib-nmr-detail-section", "data-nmr-guide": "actions" },
      h("div", { className: "ib-nmr-detail-section-head" }, h("b", null, "操作")),
      h(
        "div",
        { className: "ib-nmr-detail-actions" },
        detailAction(["queued", "running"].includes(selectedRow.simulationJob?.status) ? "模拟中…" : "模拟谱 · Mnova", ["queued", "running"].includes(selectedRow.simulationJob?.status) ? h(SpinSvg, null) : miniIcon("simulation"), !!selectedRow.simulationArtifact, () => selectedRow.simulationArtifact ? void openMnova(selectedRow, "simulation") : setSimulation(selectedRow), !selectedRow.structurePath && !selectedRow.compound?.smiles || ["queued", "running"].includes(selectedRow.simulationJob?.status) || !!selectedRow.simulationArtifact && !mnova.canUseMnova),
        detailAction("输入结构式", miniIcon("structure"), !!selectedRow.structurePath || !!selectedRow.compound?.smiles, () => openStructure(selectedRow)),
        detailAction("原始核磁 · Mnova", miniIcon("raw"), !!selectedRow.inputPath || !!selectedRow.fidPath, () => selectedRow.inputPath || selectedRow.fidPath ? void openMnova(selectedRow, "raw") : setForm(newForm(selectedRow)), (!!selectedRow.inputPath || !!selectedRow.fidPath) && !mnova.canUseMnova),
        detailAction("标峰文件 · Mnova", miniIcon("spectrum"), !!selectedRow.artifacts?.spectrum, () => void openMnova(selectedRow, "spectrum"), !selectedRow.artifacts?.spectrum || !mnova.canUseMnova),
        detailAction("标峰报告预览", h(ReadingNoteSvg, null), !!selectedRow.artifacts?.report, () => setPreview({ row: selectedRow, kind: "report" }), !selectedRow.artifacts?.report),
        detailAction("期刊格式文本", miniIcon("journal"), !!selectedRow.journalData?.peaks?.length, () => setJournal({ mode: "entry", row: selectedRow }), !selectedRow.journalData?.peaks?.length, selectedRow.journalData?.peaks?.length ? "复制/预览该条目的期刊格式核磁文本" : "尚未登记峰表；完成分析时由科研助手从 Mnova 登记")
      )
    )
  ) : null;
  return h(
    "section",
    {
      className: "ib-nmr-panel ib-md3 ib-literature-drop",
      "data-dragging": dragging ? "true" : void 0,
      "aria-label": "核磁解析，支持拖入核磁数据与结构文件",
      onDragEnter: (event) => {
        if (dataDrag(event)) {
          event.preventDefault();
          event.stopPropagation();
          dragDepth.current++;
          setDragging(true);
        }
      },
      onDragOver: (event) => {
        if (dataDrag(event)) {
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = "copy";
        }
      },
      onDragLeave: (event) => {
        if (dataDrag(event)) {
          event.preventDefault();
          event.stopPropagation();
          if (--dragDepth.current <= 0) {
            dragDepth.current = 0;
            setDragging(false);
          }
        }
      },
      onDrop: (event) => {
        if (!dataDrag(event)) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth.current = 0;
        setDragging(false);
        const target = tasks.find((row) => row.id === event.target.closest?.("[data-nmr-id]")?.dataset.nmrId && row.status === "draft");
        const files = nmrDropFiles(event.dataTransfer);
        void ingest(files, target);
      }
    },
    headerTarget ? (0, import_react_dom4.createPortal)(toolbarActions, headerTarget) : h("div", { className: "ib-group-head" }, h("h3", null, "核磁解析"), toolbarActions, h("span", { className: "ib-group-count" }, `${rows.length} 条`)),
    simulation ? h(NmrSimulationSettings, { key: simulation.id, row: simulation, onClose: () => setSimulation(false), onGenerate: (parameters) => void startSimulation(simulation, parameters) }) : null,
    deleteRow ? h(NmrDeleteDialog, { row: deleteRow, mode: deleteMode, busy, error, onCancel: () => {
      setDeleteRow(null);
      setError("");
    }, onDelete: confirmRemove }) : null,
    error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
    notice ? h("p", { className: "ib-muted", role: "status" }, notice) : null,
    dragging ? h("div", { className: "ib-literature-drop-label", role: "status" }, "松开以选择核磁输入文件") : null,
    h(
      "div",
      { className: "ib-nmr-workbench", "data-has-detail": detailNode ? "true" : "false" },
      h(
        "div",
        { className: "ib-nmr-catalog", "data-nmr-guide": "catalog" },
        rows.length ? h("div", { className: "ib-nmr-list", role: "listbox", "aria-label": "核磁条目列表" }, rows.map((row) => {
          const selected = selectedRow?.id === row.id;
          const attention = nmrAttentionFor(progress.snapshot, row);
          const activeEntries = progressEntriesForTask(progress.snapshot, row.id).filter((entry) => entry.state === "running" || entry.state === "queued");
          return h(
            "article",
            {
              key: row.id,
              className: "ib-nmr-entry" + (selected ? " ib-nmr-entry-selected" : ""),
              "data-nmr-id": row.id,
              "data-status": row.status,
              "data-selected": selected ? "true" : void 0,
              "data-attention": attention?.tone,
              role: "option",
              "aria-selected": selected,
              tabIndex: 0,
              title: row.status === "draft" ? "单击查看详情，双击编辑输入" : "单击查看核磁详情",
              onClick: () => setSelectedId(row.id),
              onDoubleClick: (event) => {
                if (!event.target.closest("button") && row.status === "draft") setForm(newForm(row));
              },
              onKeyDown: (event) => {
                if (event.target === event.currentTarget && event.key === "Enter") {
                  if (row.status === "draft") setForm(newForm(row));
                  else setSelectedId(row.id);
                }
              },
              onContextMenu: (event) => {
                event.preventDefault();
                setSelectedId(row.id);
                setMenu({ x: event.clientX, y: event.clientY, reportIds: [row.id] });
              }
            },
            attention ? h("span", { className: "ib-nmr-attention-badge", "data-tone": attention.tone, title: attention.title, "aria-label": attention.title }, "!") : null,
            h(NmrStructure, { row, projectId, call }),
            h(
              "div",
              { className: "ib-nmr-identity" },
              h(
                "div",
                { className: "ib-nmr-identity-head" },
                h("b", null, row.compound?.name || row.title || row.name),
                h("span", { className: "ib-nmr-status-chip", "data-status": row.status }, statusLabelOf(row))
              ),
              h(
                "div",
                { className: "ib-nmr-identity-meta" },
                row.compound?.formula ? h("span", null, row.compound.formula) : null,
                row.compound?.casNumber ? h("span", null, "CAS " + row.compound.casNumber) : null,
                h("time", { className: "ib-nmr-date", dateTime: entryDate(row) || void 0 }, entryDate(row) ? "日期：" + entryDate(row) : "日期未记录")
              ),
              activeEntries.length ? h("div", { className: "ib-nmr-inline-progress" }, h(SpinSvg, null), h("span", null, activeEntries[0].stage?.label || "正在处理…")) : null
            )
          );
        })) : h("div", { className: "ib-lit-empty" }, loading ? "正在读取核磁条目…" : "点击右上角「＋ 新建条目」，选择核磁原始数据和分子结构式。")
      ),
      detailNode
    ),
    form ? (0, import_react_dom4.createPortal)(h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3" }, h(
      "section",
      { className: "ib-nmr-form", role: "dialog", "aria-modal": true, "aria-label": "核磁条目输入", onDragOver: (event) => {
        if (dataDrag(event)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, onDrop: (event) => {
        if (dataDrag(event)) {
          event.preventDefault();
          event.stopPropagation();
          void ingest(nmrDropFiles(event.dataTransfer), form);
        }
      } },
      h("h3", null, form.existing ? "补全核磁输入" : "新建核磁条目"),
      h(
        "div",
        { className: "ib-nmr-input-zones" },
        h(NmrInputZone, { kind: "data", name: selectedName(form.dataFile, form.inputPath), busy, onFiles: (files) => void ingest(files, form, "data") }),
        h(NmrInputZone, { kind: "structure", name: selectedName(form.structureFile, form.structurePath), drawn: !!form.smiles.trim(), busy, onFiles: (files) => void ingest(files, form, "structure"), onDraw: () => setDrawing(true) })
      ),
      h("div", { className: "ib-form-grid" }, field("compoundName", "化合物名称（可选）"), field("nucleus", "谱核")),
      h("details", { className: "ib-nmr-more-inputs" }, h("summary", null, "更多信息"), h("div", { className: "ib-form-grid" }, field("formula", "分子式（可选）"), field("casNumber", "CAS 号（若有）"), field("deuteratedSolvent", "氘代溶剂"), field("smiles", "结构 SMILES")), h("label", { className: "ib-field" }, "分析要求", h("textarea", { value: form.instructions, disabled: busy, onChange: (event) => setForm((old) => ({ ...old, instructions: event.target.value })) }))),
      error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
      h("div", { className: "ib-form-foot" }, h("span", { className: "ib-nmr-input-progress", role: "status" }, `已选择 ${Number(dataReady) + Number(structureReady)} / 2 项（结构必选）`), h("button", { className: "ib-md3-btn ib-md3-btn-text", type: "button", disabled: busy, onClick: () => {
        setForm(null);
        setError("");
      } }, "取消"), h("button", { className: "ib-md3-btn ib-md3-btn-filled", type: "button", disabled: busy || !structureReady, onClick: () => void saveForm() }, busy ? "正在创建…" : form.existing ? "保存输入" : "新建条目"))
    )), document.body) : null,
    drawing && form ? (0, import_react_dom4.createPortal)(h("div", { className: "ib-overlay ib-nmr-drawing" }, h(KetcherEditorModal, { entry: { name: form.compoundName || form.title || "目标结构", smiles: form.smiles }, onSave: (smiles) => {
      if (!smiles?.trim()) {
        setError("请先绘制分子结构");
        return;
      }
      setForm((old) => ({ ...old, smiles, structurePath: "", structureFile: null }));
      setDrawing(false);
      setError("");
    }, onCancel: () => setDrawing(false) })), document.body) : null,
    preview ? (0, import_react_dom4.createPortal)(h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (event) => {
      if (event.target === event.currentTarget) setPreview(null);
    } }, h("section", { className: "ib-nmr-preview", role: "dialog", "aria-modal": true, "aria-label": preview.kind === "structure" ? "输入结构式预览" : preview.kind === "spectrum" ? "标峰谱图预览" : "标峰报告预览" }, h("header", null, h("b", null, preview.row.compound?.name || preview.row.title), h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text", onClick: () => setPreview(null) }, "关闭")), preview.kind === "structure" ? h(NmrStructure, { row: preview.row, projectId, call, large: true }) : preview.kind === "spectrum" ? h(NmrSpectrumPreview, { row: preview.row, projectId, large: true }) : h("iframe", { title: "核磁标峰报告", src: artifactUrl(projectId, preview.row, "report") + "&preview=1&v=" + encodeURIComponent(preview.row.updatedAt || "current") }))), document.body) : null,
    journal ? (0, import_react_dom4.createPortal)(h(NmrJournalDialog, { key: `journal-${journal.mode}-${journal.row?.id || "all"}`, mode: journal.mode, row: journal.row, rows, onClose: () => setJournal(null), notify: setNotice }), document.body) : null,
    assistant ? (0, import_react_dom4.createPortal)(h(NmrAssistantDialog, { key: `assistant-${assistant.id}`, projectId, row: assistant, onSubmitTask, onOpenConversation, onClose: () => setAssistant(null), notify: setNotice }), document.body) : null,
    active && onboarding ? (0, import_react_dom4.createPortal)(h(NmrOnboarding, { projectId, mnova, help: onboarding.help, onClose: closeOnboarding }), document.body) : null,
    menu ? (() => {
      const row = rows.find((item) => item.id === menu.reportIds?.[0]);
      const sessionId = row?.sessionId || row?.conversationSessionId;
      const gate = row ? assistantGate(row, { onSubmitTask, onOpenConversation }) : { enabled: false };
      const extraItems = [
        sessionId && onOpenConversation ? { label: "打开条目对话", onSelect: () => void Promise.resolve(onOpenConversation(sessionId)).catch((reason) => setError(reason?.message || String(reason))) } : null,
        row && gate.enabled ? { label: "异常峰位问科研助手", onSelect: () => setAssistant(row) } : null
      ].filter(Boolean);
      return h(ReadingContextMenu, { menu, onClose: closeMenu, onDelete: (ids) => remove(ids, "all"), onDeleteOutputs: (ids) => remove(ids, "outputs"), extraItems, label: "核磁条目操作" });
    })() : null
  );
}

// client/src/nmr.css.js
var m3FoundationCss = `
.ib-md3{
--m3-surface:var(--ib-bg,#F7FAF8);
--m3-surface-lowest:var(--ib-bg,#FFFFFF);
--m3-surface-low:var(--ib-panel,#F0F5F2);
--m3-surface-container-low:color-mix(in srgb,var(--ib-text,#171D1A) 4%,var(--ib-bg,#FFFFFF));
--m3-surface-container:var(--ib-panel2,#EAEFEC);
--m3-surface-container-high:color-mix(in srgb,var(--ib-text,#171D1A) 8%,var(--ib-bg,#FFFFFF));
--m3-surface-high:color-mix(in srgb,var(--ib-text,#171D1A) 12%,var(--ib-bg,#FFFFFF));
--m3-surface-highest:color-mix(in srgb,var(--ib-text,#171D1A) 16%,var(--ib-bg,#FFFFFF));
--m3-on-surface:var(--ib-text,#171D1A);
--m3-on-surface-variant:var(--ib-soft,var(--ib-muted,#404944));
--m3-outline:var(--ib-muted,#707974);
--m3-outline-variant:var(--ib-line,#D5DBD8);
--m3-primary:var(--ib-accent,#0B6B50);
--m3-on-primary:#FFFFFF;
--m3-primary-container:var(--ib-accent-soft,#C4EEDD);
--m3-on-primary-container:var(--ib-accent-ink,#002116);
--m3-secondary-container:color-mix(in srgb,var(--ib-accent,#0B6B50) 11%,var(--ib-bg,#FFFFFF));
--m3-on-secondary-container:var(--ib-accent-ink,var(--ib-text,#0D1F18));
--m3-error:var(--ib-red,#BA1A1A);
--m3-on-error:#FFFFFF;
--m3-error-container:color-mix(in srgb,var(--ib-red,#BA1A1A) 12%,var(--ib-bg,#FFFFFF));
--m3-on-error-container:var(--ib-red,#BA1A1A);
--m3-warning:color-mix(in srgb,#F59E0B 70%,var(--ib-text,#171D1A));
--m3-warning-container:color-mix(in srgb,#F59E0B 16%,var(--ib-bg,#FFFFFF));
--m3-on-warning-container:color-mix(in srgb,#F59E0B 62%,var(--ib-text,#171D1A));
--m3-success:color-mix(in srgb,#15803D 72%,var(--ib-text,#171D1A));
--m3-success-container:color-mix(in srgb,#15803D 14%,var(--ib-bg,#FFFFFF));
--m3-on-success-container:color-mix(in srgb,#15803D 62%,var(--ib-text,#171D1A));
--m3-state-hover:8%;
--m3-state-focus:10%;
--m3-state-pressed:10%;
--m3-elevation-1:0 1px 2px rgba(0,0,0,.3),0 1px 3px 1px rgba(0,0,0,.15);
--m3-elevation-3:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3);
--m3-ease:cubic-bezier(0.2,0,0,1);
color:var(--m3-on-surface);
font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;
}
.ib-md3 *,.ib-md3 *::before,.ib-md3 *::after{box-sizing:border-box}
.ib-md3 :focus-visible:not(input):not(textarea){outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3 input[type=checkbox]:focus-visible,.ib-md3 input[type=radio]:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3-btn{appearance:none;height:40px;padding:0 22px;border:0;border-radius:9999px;font:500 14px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease,box-shadow .15s ease;flex:none}
.ib-md3-btn-filled{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-md3-btn-filled:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3-btn-filled:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3-btn-filled:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3-btn-tonal{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-md3-btn-tonal:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-btn-tonal:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-btn-tonal:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-btn-outlined{background:transparent;color:var(--m3-primary);box-shadow:inset 0 0 0 1px var(--m3-outline-variant)}
.ib-md3-btn-outlined:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-outlined:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-outlined:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-text{background:transparent;color:var(--m3-primary);padding:0 16px}
.ib-md3-btn-text:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-text:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-text:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-danger{background:transparent;color:var(--m3-error);padding:0 14px}
.ib-md3-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-hover),transparent)}
.ib-md3-btn-danger:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-focus),transparent)}
.ib-md3-btn-danger:active:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-pressed),transparent)}
.ib-md3-btn-sm{height:32px;padding:0 14px;font-size:12.5px}
.ib-md3-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);box-shadow:none;cursor:not-allowed}
.ib-md3-btn-text:disabled,.ib-md3-btn-danger:disabled{background:transparent}
.ib-md3-btn-outlined:disabled{background:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--m3-on-surface) 12%,transparent)}
.ib-md3-icon-btn{appearance:none;width:38px;height:38px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s ease,color .15s ease;flex:none}
.ib-md3-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-icon-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-icon-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-icon-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip{appearance:none;min-height:32px;padding:4px 14px;border:1px solid var(--m3-outline-variant);border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;max-width:100%;transition:background .15s ease,border-color .15s ease,color .15s ease}
.ib-md3-chip:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-chip:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-chip:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-chip[aria-pressed=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-color:transparent;font-weight:600}
.ib-md3-chip[aria-pressed=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-chip:disabled{background:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip span{font-size:11.5px;font-weight:600;padding:1px 7px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-md3-chip[aria-pressed=true] span{background:color-mix(in srgb,var(--m3-on-secondary-container) 12%,transparent);color:var(--m3-on-secondary-container)}
.ib-md3.ib-md3 .ib-btn,.ib-md3.ib-md3 .ib-act{min-width:0;height:36px;padding:0 16px;border-radius:9999px;border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font:500 13px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-shadow:none;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease}
.ib-md3.ib-md3 .ib-btn:hover:enabled,.ib-md3.ib-md3 .ib-act:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:focus-visible:enabled,.ib-md3.ib-md3 .ib-act:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:active:enabled,.ib-md3.ib-md3 .ib-act:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn[data-primary],.ib-md3.ib-md3 .ib-btn[data-primary=true],.ib-md3.ib-md3 .ib-act[data-kind=accent]{background:var(--m3-primary);color:var(--m3-on-primary);border-color:transparent}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:hover:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:focus-visible:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:active:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:active:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3.ib-md3 .ib-act[data-kind=danger]{background:var(--m3-error);color:var(--m3-on-error);border-color:transparent}
.ib-md3.ib-md3 .ib-btn:disabled,.ib-md3.ib-md3 .ib-act:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]),.ib-md3.ib-md3 textarea{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;outline:none;box-sizing:border-box;transition:border-color .15s ease,box-shadow .15s ease}
.ib-md3.ib-md3 select{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;box-sizing:border-box;transition:border-color .15s ease}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):hover:not(:disabled),.ib-md3.ib-md3 textarea:hover:not(:disabled),.ib-md3.ib-md3 select:hover:not(:disabled){border-color:var(--m3-on-surface)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):focus,.ib-md3.ib-md3 textarea:focus{border-color:var(--m3-primary);box-shadow:0 0 0 2px var(--m3-primary)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):disabled,.ib-md3.ib-md3 textarea:disabled,.ib-md3.ib-md3 select:disabled{border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);background:color-mix(in srgb,var(--m3-on-surface) 4%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input[type=checkbox],.ib-md3.ib-md3 input[type=radio]{accent-color:var(--m3-primary);width:16px;height:16px}
.ib-md3.ib-md3 .ib-error{background:var(--m3-error-container);color:var(--m3-on-error-container);border:0;border-radius:14px;padding:12px 16px;font-size:13.5px;line-height:1.5}
.ib-md3.ib-md3 .ib-lit-empty{background:var(--m3-surface-low);border:0;border-radius:22px;padding:44px 24px;color:var(--m3-on-surface-variant);font-size:14px;line-height:1.6;text-align:center}
`;
var nmrCss = m3FoundationCss + `
.ib-overlay .ib-nmr-panel{container-type:inline-size;min-height:100%;box-sizing:border-box;padding:4px 0 28px;position:relative;display:flex;flex-direction:column;gap:14px;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-panel[data-dragging=true]{outline:2px dashed var(--m3-primary);outline-offset:8px;border-radius:24px;background:color-mix(in srgb,var(--m3-primary-container) 25%,transparent)}
.ib-overlay .ib-nmr-panel .ib-group-head{display:flex;align-items:center;gap:10px;margin:0 0 4px;flex-wrap:wrap}
.ib-overlay .ib-nmr-panel .ib-group-head h3{margin:0;font-size:20px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-panel .ib-group-count{font-size:12.5px;color:var(--m3-on-surface-variant);padding:3px 10px;border-radius:999px;background:var(--m3-surface-container)}
.ib-overlay .ib-nmr-panel .ib-literature-drop-label{border:0;border-radius:16px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);padding:12px 16px;font-size:13.5px;font-weight:500}
.ib-overlay .ib-nmr-panel .ib-muted{font-size:13px;color:var(--m3-on-surface-variant);margin:0;line-height:1.55}

.ib-nmr-main-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}
.ib-nmr-main-actions .ib-btn{font-size:13px!important;white-space:nowrap}

/* 工作台与条目卡片 */
.ib-overlay .ib-nmr-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,460px);gap:20px;align-items:start}
.ib-overlay .ib-nmr-workbench[data-has-detail=false]{grid-template-columns:minmax(0,1fr)}
.ib-overlay .ib-nmr-catalog{min-width:0}
.ib-overlay .ib-nmr-list{display:grid;gap:10px;margin-top:2px;container-type:inline-size}
.ib-overlay .ib-nmr-entry{position:relative;display:grid;grid-template-columns:132px minmax(0,1fr);align-items:center;gap:16px;padding:14px 16px;border:1px solid var(--m3-outline-variant);border-radius:20px;background:var(--m3-surface);box-shadow:none;cursor:pointer;transition:border-color .18s ease,box-shadow .18s ease,background .18s ease}
.ib-overlay .ib-nmr-entry:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface));box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-nmr-entry:active{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),var(--m3-surface))}
.ib-overlay .ib-nmr-entry:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-overlay .ib-nmr-entry[data-selected=true]{border-color:var(--m3-primary);background:color-mix(in srgb,var(--m3-primary-container) 26%,var(--m3-surface));box-shadow:0 0 0 1px var(--m3-primary)}
.ib-overlay .ib-nmr-attention-badge{position:absolute;top:10px;left:10px;z-index:2;width:20px;height:20px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;line-height:1;color:var(--m3-on-error);box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-nmr-attention-badge[data-tone=warn]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-overlay .ib-nmr-attention-badge[data-tone=danger]{background:var(--m3-error);color:var(--m3-on-error)}

.ib-overlay .ib-nmr-molecule{display:grid;place-items:center;min-width:0;min-height:92px;max-height:130px;padding:10px;background:#FFFFFF;border:1px solid color-mix(in srgb,var(--m3-outline-variant) 60%,transparent);border-radius:14px;color:var(--m3-on-surface-variant);font-size:12.5px;text-align:center;overflow:hidden;box-sizing:border-box}
.ib-overlay .ib-nmr-molecule img{display:block;max-width:100%;max-height:112px;object-fit:contain}
.ib-overlay .ib-nmr-identity{display:grid;gap:8px;min-width:0;overflow-wrap:anywhere}
.ib-overlay .ib-nmr-identity-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0}
.ib-overlay .ib-nmr-identity-head b{font-size:15.5px;font-weight:600;line-height:1.4;color:var(--m3-on-surface);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ib-overlay .ib-nmr-identity-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:12.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-status-chip{flex:none;margin-left:auto;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);white-space:nowrap}
.ib-overlay .ib-nmr-status-chip[data-status=completed]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-nmr-status-chip[data-status=running],.ib-overlay .ib-nmr-status-chip[data-status=queued]{background:color-mix(in srgb,var(--m3-primary) 16%,var(--m3-surface));color:var(--m3-primary)}
.ib-overlay .ib-nmr-status-chip[data-status=failed]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-overlay .ib-nmr-inline-progress{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--m3-primary)}
.ib-overlay .ib-nmr-date{color:var(--m3-on-surface-variant);font-size:12px;line-height:1.4}

/* 详情侧栏 */
.ib-overlay .ib-nmr-detail{position:sticky;top:0;display:flex;flex-direction:column;gap:12px;padding:18px;border:0;border-radius:24px;background:var(--m3-surface-low);max-height:calc(100vh - 170px);overflow-y:auto;box-sizing:border-box}
.ib-overlay .ib-nmr-detail-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-overlay .ib-nmr-detail-head h2{margin:0;font-size:14px;font-weight:600;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-detail-head-right{display:flex;align-items:center;gap:8px;margin-left:auto}
.ib-overlay .ib-nmr-detail-head-right .ib-nmr-status-chip{margin-left:0}
.ib-overlay .ib-nmr-head-folder-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--m3-on-surface-variant);cursor:pointer;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-head-folder-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-overlay .ib-nmr-detail-lead{display:flex;flex-direction:column;gap:8px}
.ib-overlay .ib-nmr-detail-lead h3{margin:0;font-size:19px;font-weight:600;line-height:1.4;color:var(--m3-on-surface);overflow-wrap:anywhere}
.ib-overlay .ib-nmr-detail-meta{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:12.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-detail-meta span{padding:3px 9px;border-radius:999px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-nmr-detail-meta time{align-self:center}
.ib-overlay .ib-nmr-detail-summary{margin:4px 0 0;padding:10px 12px;border-radius:12px;background:var(--m3-secondary-container);font-size:12.5px;line-height:1.6;color:var(--m3-on-secondary-container)}
.ib-overlay .ib-nmr-detail-primary{width:100%;justify-content:center}

.ib-overlay .ib-nmr-detail-section{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:18px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-nmr-detail-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-overlay .ib-nmr-detail-section-head b{font-size:13.5px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-mini-link{border:0;background:transparent;color:var(--m3-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;padding:4px 10px;border-radius:999px}
.ib-overlay .ib-nmr-mini-link:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-mini-link:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-detail-card{cursor:pointer;border-radius:14px;overflow:hidden}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule{min-height:150px;max-height:220px}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule img{max-height:196px}

.ib-overlay .ib-nmr-spectrum-preview{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:180px;border:1px solid color-mix(in srgb,var(--m3-outline-variant) 55%,transparent);border-radius:14px;background:#FFFFFF;overflow:hidden;color:var(--m3-on-surface-variant);font-size:12.5px;text-align:center;padding:12px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview[data-state=loaded]{padding:0;min-height:240px}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true]{flex:1;min-height:0;border:0;border-radius:0;padding:0}
.ib-overlay .ib-nmr-spectrum-preview img{display:block;width:100%;height:auto;max-height:320px;object-fit:contain;background:#FFFFFF}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] img{max-height:100%;height:100%;padding:16px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview iframe{display:block;width:100%;height:280px;border:0;background:#FFFFFF}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] iframe{height:100%;flex:1}

.ib-overlay .ib-nmr-detail-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.ib-overlay .ib-nmr-detail-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 12px;border:0;border-radius:14px;background:var(--m3-surface-low);color:var(--m3-on-surface-variant);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;min-width:0;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-detail-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-overlay .ib-nmr-detail-btn svg{flex:none}
.ib-overlay .ib-nmr-detail-btn[data-ready=true]{color:var(--m3-primary);background:var(--m3-secondary-container)}
.ib-overlay .ib-nmr-detail-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),var(--m3-surface-low))}
.ib-overlay .ib-nmr-detail-btn[data-ready=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-overlay .ib-nmr-detail-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),var(--m3-surface-low))}
.ib-overlay .ib-nmr-detail-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}

.ib-overlay .ib-nmr-analysis{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:9999px;background:var(--m3-primary);color:var(--m3-on-primary);padding:12px 20px;font:inherit;font-size:14px;font-weight:500;cursor:pointer;box-shadow:none;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-analysis:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis[data-active=true]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-nmr-analysis[data-active=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary-container) var(--m3-state-hover),var(--m3-primary-container))}
.ib-overlay .ib-nmr-analysis[data-active=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary-container) var(--m3-state-pressed),var(--m3-primary-container))}
.ib-overlay .ib-nmr-analysis:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:wait}
.ib-overlay .ib-nmr-working{display:flex;align-items:center;gap:10px;color:var(--m3-on-surface-variant);padding:14px 0}

/* 对话框与表单 */
.ib-overlay.ib-nmr-modal-backdrop{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(15,23,42,.45);backdrop-filter:blur(3px);padding:24px;box-sizing:border-box}
.ib-overlay .ib-nmr-form{width:min(860px,100%);max-height:calc(100vh - 48px);overflow:auto;background:var(--m3-surface-container-high);color:var(--m3-on-surface);border:0;border-radius:28px;padding:28px;box-sizing:border-box;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-nmr-form h3{margin:0 0 18px;font-size:21px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-form p{font-size:13.5px;line-height:1.6;margin:0 0 12px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-form details{margin-bottom:14px;padding:12px 14px;border-radius:16px;background:var(--m3-surface-low)}
.ib-overlay .ib-nmr-form summary{cursor:pointer;font-size:13.5px;font-weight:500;color:var(--m3-primary)}
.ib-overlay .ib-nmr-form details[open] summary{margin-bottom:12px}

.ib-overlay .ib-nmr-input-zones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-bottom:20px}
.ib-overlay .ib-nmr-input-zone{display:flex;flex-direction:column;align-items:stretch;min-width:0;border:2px dashed var(--m3-outline);border-radius:22px;background:var(--m3-surface-low);overflow:hidden;transition:border-color .2s ease,background .2s ease}
.ib-overlay .ib-nmr-input-zone:is([data-selected=true],[data-dragging=true]){border-color:var(--m3-primary);border-style:solid;background:color-mix(in srgb,var(--m3-primary-container) 30%,var(--m3-surface-lowest))}
.ib-overlay .ib-nmr-input-zone[data-dragging=true]{box-shadow:inset 0 0 0 2px var(--m3-primary)}
.ib-overlay .ib-nmr-input-pick{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;min-height:210px;padding:24px 18px 14px;border:0;background:transparent;color:var(--m3-on-surface);cursor:pointer;font:inherit;text-align:center}
.ib-overlay .ib-nmr-input-pick:hover:enabled{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-input-pick:active:enabled{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-pick-icon{width:52px;height:52px;border-radius:16px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:grid;place-items:center;margin-bottom:4px}
.ib-overlay .ib-nmr-input-pick b{font-size:16px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-input-name{font-size:13px;line-height:1.5;overflow-wrap:anywhere;max-width:100%;color:var(--m3-primary);font-weight:500}
.ib-overlay .ib-nmr-input-pick small{color:var(--m3-on-surface-variant);font-size:12px;line-height:1.5}
.ib-overlay .ib-nmr-draw-button{align-self:center;margin:0 16px 16px}
.ib-overlay .ib-nmr-input-zone input[hidden]{display:none}
.ib-overlay .ib-nmr-input-progress{margin-right:auto;color:var(--m3-on-surface-variant);font-size:12.5px;align-self:center}
.ib-overlay .ib-nmr-more-inputs{margin-top:4px}
.ib-overlay .ib-nmr-more-inputs summary{color:var(--m3-primary);font-size:14px;margin-bottom:12px;cursor:pointer}
.ib-overlay .ib-nmr-form .ib-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:16px}
.ib-overlay .ib-nmr-form .ib-field{display:grid;gap:6px;min-width:0;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-form .ib-field>span{font-weight:500}
.ib-overlay .ib-nmr-form :is(input:not([type=checkbox]),textarea,select){width:100%;box-sizing:border-box;min-width:0;font-size:14px!important;padding:9px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-form textarea{min-height:96px;resize:vertical;margin-top:2px}
.ib-overlay .ib-nmr-form .ib-form-foot{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap;margin:20px -28px -28px;padding:14px 28px;background:transparent;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent);position:sticky;bottom:0}
.ib-overlay .ib-nmr-form .ib-form-foot>span:first-child{margin-right:auto}

.ib-overlay .ib-nmr-preview{display:flex;flex-direction:column;width:min(1100px,100%);height:min(850px,calc(100vh - 48px));background:var(--m3-surface-container-high);color:var(--m3-on-surface);border:0;border-radius:28px;overflow:hidden;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-nmr-preview header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 24px;border-bottom:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent);font-size:17px;background:transparent}
.ib-overlay .ib-nmr-preview header b{font-weight:600;overflow-wrap:anywhere}
.ib-overlay .ib-nmr-preview iframe{flex:1;min-height:0;width:100%;border:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule{flex:1;max-height:none;min-height:0;border-radius:0;border:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule[data-large] img{width:100%;height:100%;max-height:100%;max-width:100%;object-fit:contain;padding:30px;box-sizing:border-box}
.ib-overlay.ib-nmr-drawing{position:fixed;inset:0;z-index:9500;background:transparent;pointer-events:none}
.ib-nmr-drawing>*{pointer-events:auto}

/* 模拟设置与删除 */
.ib-overlay .ib-nmr-form.ib-nmr-simulation{width:min(1280px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-sim-settings{width:min(540px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-delete-dialog{width:min(540px,100%)}
.ib-overlay .ib-nmr-delete-options{display:grid;gap:10px;margin:14px 0;padding:14px;border-radius:16px;background:var(--m3-surface-low)}
.ib-overlay .ib-nmr-delete-options label{display:flex;align-items:center;gap:10px;font-size:13.5px;color:var(--m3-on-surface);cursor:pointer}
.ib-overlay .ib-nmr-delete-options input[type=checkbox]{width:16px;flex:none}
.ib-overlay .ib-nmr-sim-settings label:has(>input[type=checkbox]){display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--m3-on-surface);padding:6px 0}
.ib-overlay .ib-nmr-sim-settings input[type=checkbox]{width:16px;accent-color:var(--m3-primary)}
.ib-overlay .ib-nmr-sim-settings details summary{margin-bottom:0}
.ib-overlay .ib-nmr-sim-structure{width:100%;height:180px;object-fit:contain;background:#FFFFFF;border-radius:12px}
.ib-overlay .ib-nmr-sim-layout{display:grid;grid-template-columns:minmax(270px,340px) minmax(0,1fr);gap:24px}
.ib-overlay .ib-nmr-sim-result{min-width:0;overflow:auto}
.ib-overlay .ib-nmr-sim-spectrum{width:100%;background:#FFFFFF;border-radius:12px}
.ib-overlay .ib-nmr-sim-exports{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
.ib-overlay .ib-nmr-sim-result table{width:100%;border-collapse:collapse;font-size:13px}
.ib-overlay .ib-nmr-sim-result td,.ib-overlay .ib-nmr-sim-result th{padding:8px 10px;border-bottom:1px solid var(--m3-outline-variant);text-align:left}
@media(max-width:800px){.ib-overlay .ib-nmr-sim-layout{grid-template-columns:1fr}}

/* Mnova 状态与诊断弹层 */
.ib-nmr-mnova-status{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:14px 16px;border:0;border-radius:18px;background:var(--m3-surface-low);color:var(--m3-on-surface)}
.ib-nmr-mnova-status[data-state=ready]{background:var(--m3-success-container);color:var(--m3-on-success-container)}
.ib-nmr-mnova-status[data-state=partial]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-nmr-mnova-status[data-state=degraded]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-nmr-mnova-dot{width:9px;height:9px;border-radius:50%;background:var(--m3-outline);margin-top:5px;flex:none}
.ib-nmr-mnova-status[data-state=ready] .ib-nmr-mnova-dot{background:var(--m3-success)}
.ib-nmr-mnova-status[data-state=partial] .ib-nmr-mnova-dot{background:var(--m3-warning)}
.ib-nmr-mnova-status[data-state=degraded] .ib-nmr-mnova-dot{background:var(--m3-error)}
.ib-nmr-mnova-status[data-state=loading] .ib-nmr-mnova-dot{background:var(--m3-primary)}
.ib-nmr-mnova-copy{display:flex;flex-direction:column;gap:3px;min-width:200px;flex:1}
.ib-nmr-mnova-copy b{font-size:13.5px;font-weight:600;color:var(--m3-on-surface)}
.ib-nmr-mnova-copy span{font-size:12.5px;line-height:1.55;color:var(--m3-on-surface-variant)}
.ib-nmr-mnova-help{flex-basis:100%;font-size:12.5px;line-height:1.6;color:var(--m3-on-surface)}
.ib-nmr-mnova-help summary{cursor:pointer;font-weight:600}
.ib-nmr-mnova-help ul,.ib-nmr-mnova-help ol{margin:6px 0 0 18px;padding:0}
.ib-nmr-mnova-help li+li{margin-top:4px}
.ib-nmr-mnova-help li[data-severity=error]{color:var(--m3-error);font-weight:600}
.ib-nmr-mnova-help li[data-severity=warning]{color:var(--m3-warning);font-weight:600}
.ib-nmr-mnova-status .ib-act{border-radius:999px}

.ib-nmr-diag-wrap{position:relative;display:inline-block}
.ib-nmr-diag-btn[data-tone=ready]{color:var(--m3-primary)}
.ib-nmr-diag-btn[data-tone=warn]{color:var(--m3-warning)}
.ib-nmr-diag-btn[data-tone=danger]{color:var(--m3-error)}
.ib-nmr-diag-popover{position:absolute;top:calc(100% + 8px);right:0;z-index:60;width:364px;max-width:85vw;padding:20px;border:0;border-radius:22px;background:var(--m3-surface-container-low);color:var(--m3-on-surface);box-shadow:var(--m3-elevation-3);white-space:normal;font-size:13.5px;line-height:1.55;text-align:left}
.ib-nmr-diag-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.ib-nmr-diag-head b{font-size:15px;font-weight:600;color:var(--m3-on-surface)}
.ib-nmr-diag-close{width:30px;height:30px;border:0;background:transparent;color:var(--m3-on-surface-variant);cursor:pointer;font-size:18px;line-height:1;padding:0;border-radius:999px;transition:background .15s ease}
.ib-nmr-diag-close:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-nmr-diag-status{display:flex;align-items:flex-start;gap:8px;font-weight:600;color:var(--m3-on-surface);margin-bottom:6px}
.ib-nmr-diag-status[data-state=ready] .ib-nmr-mnova-dot{background:var(--m3-success)}
.ib-nmr-diag-status[data-state=partial] .ib-nmr-mnova-dot{background:var(--m3-warning)}
.ib-nmr-diag-status[data-state=degraded] .ib-nmr-mnova-dot,.ib-nmr-diag-status[data-state=unknown] .ib-nmr-mnova-dot{background:var(--m3-error)}
.ib-nmr-diag-status[data-state=loading] .ib-nmr-mnova-dot{background:var(--m3-primary)}
.ib-nmr-diag-detail{margin:0 0 8px;font-size:12.5px;color:var(--m3-on-surface-variant);overflow-wrap:anywhere}
.ib-nmr-diag-issues,.ib-nmr-diag-guidance{margin:6px 0 10px 18px;padding:0;font-size:12.5px;line-height:1.55}
.ib-nmr-diag-issues li+li,.ib-nmr-diag-guidance li+li{margin-top:4px}
.ib-nmr-diag-issues li[data-severity=error]{color:var(--m3-error);font-weight:600}
.ib-nmr-diag-issues li[data-severity=warning]{color:var(--m3-warning);font-weight:600}
.ib-nmr-diag-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px}
.ib-nmr-diag-popover .ib-btn{height:34px;padding:0 14px;border:0;border-radius:999px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-size:12.5px;cursor:pointer}
.ib-nmr-diag-popover .ib-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary)}

/* 期刊格式与科研助手对话框 */
.ib-overlay .ib-nmr-journal-dialog{width:min(780px,100%)}
.ib-overlay .ib-nmr-assistant-dialog{width:min(680px,100%)}
.ib-overlay .ib-nmr-journal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}
.ib-overlay .ib-nmr-journal-head h3{margin:0 0 4px}
.ib-overlay .ib-nmr-journal-head p{margin:0;font-size:13px}
.ib-overlay .ib-nmr-journal-warning{margin:0 0 12px;padding:10px 14px;border:0;border-radius:12px;background:var(--m3-warning-container);color:var(--m3-on-warning-container);font-size:13px;line-height:1.55}
.ib-overlay .ib-nmr-journal-config{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:14px}
.ib-overlay .ib-nmr-journal-config .ib-field{display:grid;gap:6px;font-size:13px}
.ib-overlay .ib-nmr-journal-config :is(input,select){width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:inherit;min-height:40px}
.ib-overlay .ib-nmr-journal-check>span:last-child{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-journal-check input[type=checkbox]{width:16px;margin-right:6px}
.ib-overlay .ib-nmr-journal-preview textarea{min-height:120px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px!important;line-height:1.6;white-space:pre-wrap}
.ib-overlay .ib-nmr-assistant-dialog textarea{min-height:100px}
@media(max-width:600px){.ib-overlay .ib-nmr-journal-config{grid-template-columns:minmax(0,1fr)}}

/* 新手引导弹层（置于 portal 外层 .ib-md3 之外，自带胶囊按钮） */
.ib-nmr-onboarding{width:min(700px,100%)}
.ib-nmr-onboarding-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}
.ib-nmr-onboarding-head h3{margin:0 0 4px}
.ib-nmr-onboarding-progress{display:flex;gap:6px;margin-bottom:18px}
.ib-nmr-onboarding-progress span{height:5px;flex:1;border-radius:999px;background:var(--m3-outline-variant)}
.ib-nmr-onboarding-progress span[data-done=true],.ib-nmr-onboarding-progress span[data-active=true]{background:var(--m3-primary)}
.ib-nmr-onboarding-step{min-height:210px;padding:20px;border:0;border-radius:18px;background:var(--m3-surface-low);color:var(--m3-on-surface)}
.ib-nmr-onboarding-step h4{margin:0 0 10px;font-size:18px}
.ib-nmr-onboarding-step p{margin:0 0 12px;font-size:14px;line-height:1.75;white-space:pre-line}
.ib-nmr-onboarding-foot{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px}
.ib-nmr-onboarding-foot>span{margin-right:auto}

.ib-nmr-guide-layer{position:fixed;inset:0;z-index:10030;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--ib-text,#171d1a)}
.ib-nmr-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.5)}
.ib-nmr-guide-spotlight{position:fixed;border-radius:16px;border:2.5px solid var(--ib-accent,#0b6b50);box-shadow:0 0 0 9999px rgba(15,23,42,.5),0 0 0 5px color-mix(in srgb,var(--ib-accent,#0b6b50) 24%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-nmr-guide-card{position:fixed;width:min(384px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:24px;background:var(--ib-bg,#fff);color:var(--ib-text,#171d1a);padding:22px 24px 18px;box-shadow:0 24px 64px rgba(15,23,42,.28),0 4px 16px rgba(15,23,42,.12);outline:none;transition:top .22s ease,left .22s ease}
.ib-nmr-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ib-nmr-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:var(--ib-accent-soft,#c4eedd);color:var(--ib-accent-ink,#002116);font-size:12px;font-weight:600;line-height:1.2}
.ib-nmr-guide-head-right{display:flex;align-items:center;gap:10px;flex:none}
.ib-nmr-guide-count{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums}
.ib-nmr-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0}
.ib-nmr-guide-close:hover{background:var(--ib-panel2,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-nmr-guide-title{margin:0 0 8px;font-size:18px;font-weight:600;line-height:1.4}
.ib-nmr-guide-body{margin:0;font-size:13.5px;line-height:1.72;color:var(--ib-soft,#475569);white-space:pre-line}
.ib-nmr-guide-hint{margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--ib-muted,#64748b)}
.ib-nmr-guide-dots{display:flex;gap:6px;margin:18px 0 14px}
.ib-nmr-guide-dot{width:7px;height:7px;border-radius:50%;background:var(--ib-line,#cbd5e1);transition:width .2s ease,background .2s ease}
.ib-nmr-guide-dot[data-active=true]{background:var(--ib-accent,#0b6b50);width:22px;border-radius:999px}
.ib-nmr-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}
.ib-nmr-guide-skip{border:0;border-radius:999px;background:transparent;color:var(--ib-muted,#64748b);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:8px 10px}
.ib-nmr-guide-skip:hover{background:var(--ib-panel,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-nmr-guide-actions{display:flex;gap:8px}
.ib-nmr-guide-btn{border:0;border-radius:999px;background:var(--ib-panel2,var(--ib-panel,#f1f5f9));color:var(--ib-text,#171d1a);font:inherit;font-size:13.5px;font-weight:500;height:38px;padding:0 18px;cursor:pointer}
.ib-nmr-guide-btn:hover:not(:disabled){background:var(--ib-line,#e2e8f0)}
.ib-nmr-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#0b6b50));color:var(--ib-fill-ink,#fff);font-weight:600}
.ib-nmr-guide-btn[data-primary=true]:hover:not(:disabled){background:var(--ib-fill-hover,var(--ib-accent,#0b6b50));filter:brightness(.94)}
.ib-nmr-guide-btn:focus-visible,.ib-nmr-guide-close:focus-visible,.ib-nmr-guide-skip:focus-visible{outline:3px solid var(--ib-accent,#0b6b50);outline-offset:2px}
@media(prefers-reduced-motion:reduce){.ib-nmr-guide-spotlight,.ib-nmr-guide-card{transition:none}}

@container(max-width:760px){.ib-overlay .ib-nmr-workbench{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-detail{position:static;max-height:none}}
@container(max-width:650px){.ib-overlay .ib-nmr-entry{grid-template-columns:110px minmax(0,1fr);gap:12px}.ib-overlay .ib-nmr-molecule{grid-row:auto}}
@container(max-width:380px){.ib-overlay .ib-nmr-entry{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-identity-head{flex-wrap:wrap}.ib-overlay .ib-nmr-status-chip{margin-left:0}}
@media(max-width:960px){.ib-overlay .ib-nmr-workbench{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-detail{position:static;max-height:none}}
@media(max-width:600px){.ib-overlay .ib-nmr-form .ib-form-grid,.ib-overlay .ib-nmr-input-zones{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-input-pick{min-height:170px}.ib-overlay.ib-nmr-modal-backdrop{padding:12px}.ib-overlay .ib-nmr-form{padding:20px;max-height:calc(100dvh - 24px)}.ib-overlay .ib-nmr-form .ib-form-foot{margin:18px -20px -20px;padding:14px 20px;bottom:-20px}}
`;

// client/src/progress/nmr-progress.css.js
var nmrProgressCss = `
.ib-nmr-progress{--ib-np-line:var(--ib-line,#d8e0e8);--ib-np-ink:var(--ib-text,#17242f);--ib-np-muted:var(--ib-muted,#5b6b7c);--ib-np-bg:var(--ib-bg,#ffffff);--ib-np-card:var(--ib-panel,#f1f5f9);--ib-np-run:var(--ib-accent,#0b6b50);--ib-np-warn:#b45309;--ib-np-danger:var(--ib-red,#b91c1c);display:flex;flex-direction:column;gap:10px;margin:0 0 12px;padding:14px 16px;border:0;border-radius:18px;background:var(--ib-panel,#f1f5f9);font-size:12px;color:var(--ib-np-ink)}
.ib-nmr-progress[data-variant=detail]{margin:0;padding:12px 14px;background:var(--ib-panel2,var(--ib-panel,#eaefec));border-radius:16px}
.ib-nmr-progress-head{display:flex;align-items:center;gap:8px}
.ib-nmr-progress-head b{font-size:13px;font-weight:600;color:var(--ib-np-ink)}
.ib-nmr-progress-head small{margin-left:auto;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-list{display:flex;flex-direction:column;gap:8px;min-width:0}
.ib-nmr-progress-item{display:flex;flex-direction:column;gap:7px;min-width:0;padding:11px 12px;border:0;border-radius:14px;background:var(--ib-bg,#ffffff);color:var(--ib-np-ink)}
.ib-nmr-progress-item[data-state=failed]{background:color-mix(in srgb,var(--ib-np-danger) 8%,var(--ib-bg,#ffffff))}
.ib-nmr-progress-item[data-liveness=stalled]{background:color-mix(in srgb,var(--ib-np-warn) 10%,var(--ib-bg,#ffffff))}
.ib-nmr-progress-row{display:flex;align-items:center;gap:6px;min-width:0}
.ib-nmr-progress-title{flex:1;min-width:0;font-weight:600;color:var(--ib-np-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-kind{flex:none;color:var(--ib-np-muted);font-size:10.5px;border:0;border-radius:999px;padding:2px 8px;background:var(--ib-np-card)}
.ib-nmr-progress-chip{flex:none;font-size:10.5px;font-weight:600;border-radius:999px;padding:3px 9px;background:var(--ib-np-card);color:var(--ib-np-muted)}
.ib-nmr-progress-chip[data-tone=run]{background:var(--ib-accent-soft,color-mix(in srgb,var(--ib-np-run) 14%,#fff));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-chip[data-tone=warn]{background:color-mix(in srgb,var(--ib-np-warn) 16%,var(--ib-np-bg));color:var(--ib-np-warn)}
.ib-nmr-progress-chip[data-tone=danger]{background:color-mix(in srgb,var(--ib-np-danger) 14%,var(--ib-np-bg));color:var(--ib-np-danger)}
.ib-nmr-progress-chip[data-tone=ok]{background:var(--ib-accent-soft,color-mix(in srgb,var(--ib-np-run) 14%,#fff));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-meta{display:flex;align-items:center;gap:8px;min-width:0;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-stage{flex:1;min-width:0;color:var(--ib-np-ink)}
.ib-nmr-progress-bar{height:6px;border-radius:999px;background:color-mix(in srgb,var(--ib-np-ink) 10%,var(--ib-np-bg));overflow:hidden;position:relative}
.ib-nmr-progress-bar>i{display:block;height:100%;background:var(--ib-np-run);border-radius:999px;transition:width .3s cubic-bezier(0.2,0,0,1)}
.ib-nmr-progress-bar[data-indeterminate=true]>i{width:38%;animation:ib-nmr-progress-indeterminate 1.2s ease-in-out infinite}
@keyframes ib-nmr-progress-indeterminate{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
.ib-nmr-progress-error{color:var(--ib-np-danger);font-size:11.5px;line-height:1.45;word-break:break-word}
.ib-nmr-progress-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-nmr-progress-btn{appearance:none;border:0;background:var(--ib-np-card);color:var(--ib-np-ink);border-radius:9999px;padding:4px 12px;font:inherit;font-size:11.5px;font-weight:500;line-height:18px;cursor:pointer;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-nmr-progress-btn:hover:enabled{background:color-mix(in srgb,var(--ib-np-ink) 8%,var(--ib-np-card));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-btn:focus-visible{outline:3px solid var(--ib-np-run);outline-offset:2px}
.ib-nmr-progress-btn:disabled{background:color-mix(in srgb,var(--ib-np-ink) 10%,transparent);color:color-mix(in srgb,var(--ib-np-ink) 38%,transparent);opacity:1;cursor:not-allowed}
`;

// client/src/entry.js
var inject = [];
function apply(ctx) {
  ctx.effect(() => injectStyle("ib-nmr-plugin-styles", nmrCss), "nmr.client.css");
  ctx.effect(() => injectStyle("ib-nmr-progress-styles", nmrProgressCss), "nmr.client.progress.css");
  ctx.effect(
    () => registerProjectPanel({
      id: "characterization",
      pluginId: "nmr",
      override: true,
      render: NmrPanel
    }),
    "nmr.client.panel"
  );
}
/*! Bundled license information:

jszip/dist/jszip.min.js:
  (*!

  JSZip v3.10.2 - A JavaScript class for generating and reading zip files
  <http://stuartk.com/jszip>

  (c) 2009-2016 Stuart Knightley <stuart [at] stuartk.com>
  Dual licenced under the MIT license or GPLv3. See https://raw.github.com/Stuk/jszip/main/LICENSE.markdown.

  JSZip uses the library pako released under the MIT license :
  https://github.com/nodeca/pako/blob/main/LICENSE
  *)
*/
exports.apply = apply; exports.inject = inject; return module.exports; } });
