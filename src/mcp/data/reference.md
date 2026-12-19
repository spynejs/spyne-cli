# SpyneJS Reference

> Generated from `reference/` in the order defined by `reference-order.config.js`.

## Contents

- [SpyneApp](#spyneapp)
- [SpyneAppProperties](#spyneappproperties)
- [ViewStream](#viewstream)
- [DomElement](#domelement)
- [DomElementTemplate](#domelementtemplate)
- [Channel](#channel)
- [ChannelPayload](#channelpayload)
- [ChannelPayloadFilter](#channelpayloadfilter)
- [ChannelFetch](#channelfetch)
- [ChannelFetchUtil](#channelfetchutil)
- [SpyneTrait](#spynetrait)
- [SpynePlugin](#spyneplugin)

## SpyneApp

### Initialize

#### SpyneApp.init

> Initialize

##### Signature

```javascript
init(config: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| config | {} | Object | Object containing application setup parameters. |
| └─debug | false | Boolean | Enables developer-friendly logs that assist with app initialization and channel wiring. |
| └─strict | false | Boolean | Activates a Trusted Types policy to prevent unsafe HTML injection. |
| └─pluginMethods | [] | Array | Allows plugins to add methods to the application. |

##### Description

The init() method boots up the SpyneJS application using the provided configuration.

It sets up:

🔒 SpyneJS applications are initialized in memory. The application instance is not attached to the global window object and remains self-contained.

- Event channels (UI, Route, Window).
- Application-level flags (debug, strict).
- Optional plugin methods for global access.

---

#### SpyneApp.registerChannel

> Initialize

##### Signature

```javascript
registerChannel()
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| c | (required) | Channel | Channel instance. |

##### Description

Channels are accessible only after using registerChannel, which enforces unique names across all loaded channels.

When you register a channel, its RxJS Subject is added to the ChannelsMap.

---

#### SpyneApp.registerPlugin

> Initialize

##### Signature

```javascript
registerPlugin()
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| plugin | (required) | SpynePlugin | The initialized plugin to be registered. |

##### Description

Plugins are registered so that they have the correct SpyneApp instance.

Plugins should be vetted as they have complete access to your application.

---

#### SpyneApp.listChannels

> Initialize

##### Signature

```javascript
listChannels()
```

##### Description

In Debug mode, lists channels in the console log.

---

#### Application Properties

These application-level properties configure debugging and the security posture for the entire application.

##### debug Mode

Debug mode helps developers identify and resolve issues with application “wiring,” which refers to connecting ViewStream, Channel, and SpyneTrait instances through Action labels and method names.

When enabled, debug mode logs detailed warnings for:

- Missing or mismatched action labels
- Incorrect or undefined method names
- Potential syntax or configuration issues

This facilitates faster troubleshooting during development and helps ensure a properly functioning VBL structure.

##### Security Configuration

SpyneJS sanitizes by default. Template HTML, fetched data, and element attribute values are all sanitized (via DOMPurify) with no configuration required — the properties below adjust the posture rather than switch protection on.

Security is decided once per application, at init:

###### Example Security Configuration

```json
{
  "debug": true,
  "strict": true,
  "mode": "app",
  "disableSanitize": false,
  "iframes": {
    "allow": true,
    "allowedOrigins": ["https://www.youtube.com"],
    "sandbox": "allow-scripts allow-same-origin allow-popups"
  },
  "anchors": {
    "allowTarget": true,
    "addNoopener": true,
    "allowedDomains": ["https://github.com"]
  },
  "customElements": ["my-widget"]
}
```

##### mode

The `mode` property selects the sanitization posture:

- **app** (default): The strict production posture. Scripts, iframes, form elements, and data-* attributes are stripped from dynamic data.
- **richtext**: The permissive posture for CMS and authoring tools. Admits rich content — tables, media, figures, and sandboxed iframes. (`authoring` and `development` are accepted aliases.)

Fetched data (ChannelFetch) is always sanitized with the app posture, regardless of the configured mode — remote data is untrusted by definition. Individual fetch channels can opt out with their own `disableSanitize` property for trusted feeds.

URL-bearing attribute values (href, src, action, etc.) are validated against a safe scheme policy in both modes: https, mailto, tel, data:image and relative URLs pass; javascript: and other executable schemes are removed, including whitespace-obfuscated variants. Event-handler attributes (on*) are always removed — `broadcastEvents` is the declared mechanism for interactivity.

##### strict Mode

Sanitization is always active; Strict mode adds a second layer. When enabled, it registers a Trusted Types `default` policy so that HTML reaching DOM injection sinks (such as innerHTML) routes through sanitization at the browser level.

This is the recommended production posture: `mode: "app"` with `strict: true`.

Note: browser enforcement of Trusted Types additionally requires serving the CSP header `require-trusted-types-for 'script'`. Without it, the policy sanitizes what SpyneJS renders but the browser does not block direct sink writes elsewhere.

##### iframes

The `iframes` property gives iframes a first-class policy instead of an all-or-nothing rule per mode:

- **allow**: When omitted, iframes follow the mode default (allowed in richtext, stripped in app). Set `true` to admit iframes in app mode, or `false` to strip them even in richtext.
- **allowedOrigins**: An optional list of origins for cross-origin embeds (e.g. `["https://www.youtube.com"]`). When empty, any https origin is allowed.
- **sandbox**: The sandbox value forced onto iframes that lack one (default: `allow-scripts allow-same-origin allow-popups`). An author-specified sandbox always wins. Set `false` to disable forcing.

The src policy: same-origin iframes — including relative URLs — are always allowed, since the page embedding its own origin adds no attack surface. Cross-origin embeds must be https, with http permitted on localhost hosts (a secure context) to keep local development friction-free. Executable schemes are always blocked.

##### anchors

The `anchors` property governs links in dynamic content:

- **allowTarget** (default true): Anchors keep their target attribute in every mode. Any browsing-context name is honored — the four keywords as well as named windows like `target="blank"` — and every target other than `_self`, `_parent`, and `_top` automatically receives `rel="noopener noreferrer"`, neutralizing reverse-tabnabbing. Set false to strip target everywhere.
- **addNoopener** (default true): Controls the automatic rel enforcement.
- **allowedDomains**: An optional list of origins for cross-origin hrefs (e.g. `["https://github.com"]`). When set, cross-origin hrefs outside the list are removed. Same-origin and relative hrefs, mailto:, and tel: are never restricted.

The legacy top-level `allowTargetAttr` and `addNoopener` config keys are honored as fallbacks.

##### customElements

The framework’s own `spyne-*` custom elements (such as the CMS proxy’s content wrappers) are always admitted by the sanitizers. Additional web components are registered via `config.customElements`, or at runtime with `allowCustomElements()` — useful for plugins, which register after init.

Registration is additive-only, and names must contain a hyphen per the custom-element spec — built-in tags like script or iframe can never be admitted through this path. Attributes on custom elements are limited to data-*.

##### disableSanitize

The kill switch. When `true`, all HTML, data, and attribute sanitization is completely disabled — intended for legacy migration and debugging only. It is the only full passthrough in the framework, it is config-explicit (never derived from the environment), and it logs a prominent security warning at init.

**Never enable this setting in production.**

#### Configuration: Route Channel

This configuration assists the **Route Channel** in its dual purpose of updating navigation and emitting navigation changes as structured data.

Future updates will enhance the configurator UI with more customization options and deeper AI integration.

##### Example Configuration

```json
{
  "channels": {
    "ROUTE": {
      "routes": {
        "routePath": {
          "routeName": "pageId",
          "home": ["", "index.html"],
          "page-1": {
            "routePath": {
              "routeName": "cardId",
              "card-1": "card-1"
            }
          }
        }
      }
    }
  }
}
```

##### How Navigation and Data are Connected

The **routes** object consists of nested `routePath` objects that mirror the hierarchical structure of your application's navigation.

Each routePath includes:

- **routeName**: Defines the key to identify URL segments.
- **route properties**: Maps URL segments to route data.

These route properties have values defined as:

- **String**: Maps a single property directly to a specific URL string or glob pattern.
- **Array**: Maps multiple URL strings or glob patterns, allowing flexible URL matching.

##### The Structure of a routePath

Each routePath follows a simple key-value structure to translate navigation data into URL segments:

```json
{
  "routeName": "key",
  "routeProperty": "valueForURLSegment"
}
```

##### Example: Navigation and Data

Consider this simplified routePath example to demonstrate how properties define navigation links and emitted data:

```json
{
  "routeName": "pageId",
  "page-1": ["page-one", "page-1"]
}
```

##### Navigation Link Example

Using the routeName defined as `"pageId"`, you create navigation links by assigning the appropriate route property value as a dataset attribute, such as `data-page-id`.

Dataset attributes automatically convert to camelCase.

```html
<a data-channel="ROUTE" data-page-id="page-1">Page One</a>
```

##### URLs Generated by the Route Channel

When the above link is clicked, the Route Channel captures the event and updates the browser's location to one of the following formats, based on the routing style you've configured:

```text
Slash notation: /page-one
Query notation: ?pageId=page-one
Hash notation:  /#page-one
```

##### Emitted routeData

When the location is updated, the Route Channel translates the URL and emits structured routeData in its ChannelPayload.

```json
{
  "pageId": "page-1"
}
```

#### Window Channel Configuration

This determines the global browser events to be captured and emitted by the Window Channel.

Events such as **scroll**, **resize**, and **orientation** offer additional options, including a debounce setting, which helps control the frequency of emitted events.

##### Media Queries

This uses the matchMedia method to capture responsive layout changes.

Media query changes returns the action, `CHANNEL_WINDOW_MEDIA_QUERY_EVENT`, along with `mediaQueryName` in the payload.

```
{
  "channels": {
    "WINDOW": {
      "mediaQueries": {
        "myMQ": "(max-width: 768px)"
      }
    }
  }
}
```

##### Global Events

Below is a comprehensive list of available global events along with their corresponding action labels:

| Window Event | Window Channel Action |
|---|---|
| `abort` | `CHANNEL_WINDOW_ABORT_EVENT` |
| `afterprint` | `CHANNEL_WINDOW_AFTERPRINT_EVENT` |
| `animationend` | `CHANNEL_WINDOW_ANIMATIONEND_EVENT` |
| `animationiteration` | `CHANNEL_WINDOW_ANIMATIONITERATION_EVENT` |
| `animationstart` | `CHANNEL_WINDOW_ANIMATIONSTART_EVENT` |
| `appinstalled` | `CHANNEL_WINDOW_APPINSTALLED_EVENT` |
| `beforeprint` | `CHANNEL_WINDOW_BEFOREPRINT_EVENT` |
| `beforeunload` | `CHANNEL_WINDOW_BEFOREUNLOAD_EVENT` |
| `beginevent` | `CHANNEL_WINDOW_BEGINEVENT_EVENT` |
| `blur` | `CHANNEL_WINDOW_BLUR_EVENT` |
| `cached` | `CHANNEL_WINDOW_CACHED_EVENT` |
| `change` | `CHANNEL_WINDOW_CHANGE_EVENT` |
| `click` | `CHANNEL_WINDOW_CLICK_EVENT` |
| `close` | `CHANNEL_WINDOW_CLOSE_EVENT` |
| `compositionend` | `CHANNEL_WINDOW_COMPOSITIONEND_EVENT` |
| `compositionstart` | `CHANNEL_WINDOW_COMPOSITIONSTART_EVENT` |
| `compositionupdate` | `CHANNEL_WINDOW_COMPOSITIONUPDATE_EVENT` |
| `copy` | `CHANNEL_WINDOW_COPY_EVENT` |
| `cut` | `CHANNEL_WINDOW_CUT_EVENT` |
| `dblclick` | `CHANNEL_WINDOW_DBLCLICK_EVENT` |
| `devicechange` | `CHANNEL_WINDOW_DEVICECHANGE_EVENT` |
| `devicelight` | `CHANNEL_WINDOW_DEVICELIGHT_EVENT` |
| `devicemotion` | `CHANNEL_WINDOW_DEVICEMOTION_EVENT` |
| `deviceorientation` | `CHANNEL_WINDOW_DEVICEORIENTATION_EVENT` |
| `deviceproximity` | `CHANNEL_WINDOW_DEVICEPROXIMITY_EVENT` |
| `domattributenamechanged` | `CHANNEL_WINDOW_DOMATTRIBUTENAMECHANGED_EVENT` |
| `domattrmodified` | `CHANNEL_WINDOW_DOMATTRMODIFIED_EVENT` |
| `domcharacterdatamodified` | `CHANNEL_WINDOW_DOMCHARACTERDATAMODIFIED_EVENT` |
| `domcontentloaded` | `CHANNEL_WINDOW_DOMCONTENTLOADED_EVENT` |
| `domelementnamechanged` | `CHANNEL_WINDOW_DOMELEMENTNAMECHANGED_EVENT` |
| `dragend` | `CHANNEL_WINDOW_DRAGEND_EVENT` |
| `dragenter` | `CHANNEL_WINDOW_DRAGENTER_EVENT` |
| `dragleave` | `CHANNEL_WINDOW_DRAGLEAVE_EVENT` |
| `dragover` | `CHANNEL_WINDOW_DRAGOVER_EVENT` |
| `dragstart` | `CHANNEL_WINDOW_DRAGSTART_EVENT` |
| `drag` | `CHANNEL_WINDOW_DRAG_EVENT` |
| `drop` | `CHANNEL_WINDOW_DROP_EVENT` |
| `error` | `CHANNEL_WINDOW_ERROR_EVENT` |
| `focusin` | `CHANNEL_WINDOW_FOCUSIN_EVENT` |
| `focus` | `CHANNEL_WINDOW_FOCUS_EVENT` |
| `fullscreenchange` | `CHANNEL_WINDOW_FULLSCREENCHANGE_EVENT` |
| `fullscreenerror` | `CHANNEL_WINDOW_FULLSCREENERROR_EVENT` |
| `hashchange` | `CHANNEL_WINDOW_HASHCHANGE_EVENT` |
| `input` | `CHANNEL_WINDOW_INPUT_EVENT` |
| `invalid` | `CHANNEL_WINDOW_INVALID_EVENT` |
| `keydown` | `CHANNEL_WINDOW_KEYDOWN_EVENT` |
| `keypress` | `CHANNEL_WINDOW_KEYPRESS_EVENT` |
| `keyup` | `CHANNEL_WINDOW_KEYUP_EVENT` |
| `load` | `CHANNEL_WINDOW_LOAD_EVENT` |
| `message` | `CHANNEL_WINDOW_MESSAGE_EVENT` |
| `mousedown` | `CHANNEL_WINDOW_MOUSEDOWN_EVENT` |
| `mouseenter` | `CHANNEL_WINDOW_MOUSEENTER_EVENT` |
| `mouseleave` | `CHANNEL_WINDOW_MOUSELEAVE_EVENT` |
| `mousemove` | `CHANNEL_WINDOW_MOUSEMOVE_EVENT` |
| `mouseout` | `CHANNEL_WINDOW_MOUSEOUT_EVENT` |
| `mouseover` | `CHANNEL_WINDOW_MOUSEOVER_EVENT` |
| `mouseup` | `CHANNEL_WINDOW_MOUSEUP_EVENT` |
| `mousewheel` | `CHANNEL_WINDOW_MOUSEWHEEL_EVENT` |
| `offline` | `CHANNEL_WINDOW_OFFLINE_EVENT` |
| `online` | `CHANNEL_WINDOW_ONLINE_EVENT` |
| `open` | `CHANNEL_WINDOW_OPEN_EVENT` |
| `pagehide` | `CHANNEL_WINDOW_PAGEHIDE_EVENT` |
| `pageshow` | `CHANNEL_WINDOW_PAGESHOW_EVENT` |
| `paste` | `CHANNEL_WINDOW_PASTE_EVENT` |
| `popstate` | `CHANNEL_WINDOW_POPSTATE_EVENT` |
| `progressevents` | `CHANNEL_WINDOW_PROGRESSEVENTS_EVENT` |
| `reset` | `CHANNEL_WINDOW_RESET_EVENT` |
| `storage` | `CHANNEL_WINDOW_STORAGE_EVENT` |
| `submit` | `CHANNEL_WINDOW_SUBMIT_EVENT` |
| `transitioncancel` | `CHANNEL_WINDOW_TRANSITIONCANCEL_EVENT` |
| `transitionend` | `CHANNEL_WINDOW_TRANSITIONEND_EVENT` |
| `transitionrun` | `CHANNEL_WINDOW_TRANSITIONRUN_EVENT` |
| `transitionstart` | `CHANNEL_WINDOW_TRANSITIONSTART_EVENT` |
| `unload` | `CHANNEL_WINDOW_UNLOAD_EVENT` |

## SpyneAppProperties

### Methods

#### SpyneAppProperties.setProp

> Methods

##### Signature

```javascript
setProp(key: String, value: Any, isTemp: Boolean = false)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| key | (required) | String | The key under which the property is stored. |
| value | undefined | Any | The value to be stored. |
| isTemp | false | Boolean | When true, the first retrieval removes the property from memory. |

##### Description

Allows for the persistent or temporary storage of properties.

---

#### SpyneAppProperties.getProp

> Methods

##### Signature

```javascript
getProp(key: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| key | (required) | String | The key for the requested property. |

##### Description

Get properties set by the setProp method.

---

### Methodss

#### SpyneAppProperties.getNavLinks

> Methods

##### Signature

```javascript
getNavLinks()
```

##### Description

Returns the dynamically generated navigation links that can be used to render the application's main navigation.

---

### Methods

#### SpyneAppProperties.getChannelActions

> Methods

##### Signature

```javascript
getChannelActions(channelName: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | The name of the requested Channel. |

##### Description

Returns a list of all registered actions for the Channel.

---

#### SpyneAppProperties.getChannelConfig

> Methods

##### Signature

```javascript
getChannelConfig(channelName: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | The name of the requested Channel. |

##### Description

Returns the configuration file for either the Window or Route Channels.

---

## ViewStream

### new Instance

#### ViewStream.constructor

> new Instance

##### Signature

```javascript
constructor(props: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| props | {} | Object | Contains all properties for the instance. |
| └─tagName | "div" | String | The tag name of the HTML root element. |
| └─[Attributes] | — | HTML Attributes | HTML attributes (id, class, dataset, etc.) applied to the root element.
Click here for a complete list of attributes. |
| └─template | undefined | HTML Template  HTML String | The HTML markup for rendering dynamic content.
See DomElementTemplate for syntax. |
|  |  | String Literal | Renders HTML content using String Literals |
| └─data | undefined | Object \| Array \| String | Data used for placeholder replacement in template. If a string is provided, it becomes text content. |
| └─traits | [] | SpyneTrait Class | An array of SpyneTrait classes. Each trait's methods are bound to the ViewStream instance, adding custom logic or behaviors. |
| └─channels | [] | String \| Array | One or more channel names. Each entry is either "CHANNEL_NAME" or [CHANNEL_NAME, true],  the boolean skips first event.  See .addActionListeners for more info. |
| └─el | undefined | HTML Element / DOM Element | Usually defined by tagName, but can be added as an existing DOM element. |

##### Description

Creates a new ViewStream instance responsible for rendering and managing a DOM element, using the provided configuration (*props*).

**The constructor declaratively sets up:**

The constructor shows how ViewStreams declaratively wire structure, content, and behavior — forming modular, scalable building blocks inside a SpyneJS application.

- tagName + Attributes: Defines the root DOM element for the ViewStream. In most cases, a new element is created; providing an existing el is an optional edge case.
- template + data: Generate the view's HTML markup or text content dynamically.
- traits: Attach reusable logic methods to the ViewStream instance — cleanly separating functionality from structure.
- channels: Integrate behavior streams by listening to or broadcasting through named Channels.

---

### Rendering

#### ViewStream.appendToDom

> Rendering

##### Signature

```javascript
appendToDom(node: DOM Element)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| node | (required) | DOM Element | Existing DOM element |

##### Description

Appends the ViewStream instance's root element as the last child of the specified node.

---

#### ViewStream.prependToDom

> Rendering

##### Signature

```javascript
prependToDom(node: DOM Element)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| node | (required) | DOM Element | Any current DOM element that will appendChild. |

##### Description

Prepends the root element as the first child of the DOM element.

---

#### ViewStream.appendToDomAfter

> Rendering

##### Signature

```javascript
appendToDomAfter(node: DOM Element)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| node | (required) | DOM Element | The new element is inserted after the reference node. |

##### Description

Appends the ViewStream instance's root element into the parent of the specified node, directly after that node.

This is useful for injecting elements in between existing DOM elements.

---

#### ViewStream.appendToNull

> Rendering

##### Signature

```javascript
appendToNull()
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
|  |  |  |  |

##### Description

Adds the ViewStream instance to a hidden DOM element with the ID *#spyne-null-views*.

This enables the component to remain functionally active (e.g., listening on channels, running methods) but visually hidden from the application.

---

#### ViewStream.appendView

> Rendering

##### Signature

```javascript
appendView(v: ViewStream, query: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| v | (required) | ViewStream | The child ViewStream instance to be appended to this (parent) ViewStream. |
| query | undefined | String | Allows the ViewStream to be appended to a child element of the ViewStream. |

##### Description

Appends the child ViewStream instance *(v)* to this parent view.

If query is provided, the child view is appended to the element that matches the query inside the parent's DOM.

ViewStream instances can be nested at any point after the parent has been added to the DOM.

**Parent / Child Chain**Nested instances create an internal observable chain to transmit lifecycle events such as render and dispose.

---

#### ViewStream.prependView

> Rendering

##### Signature

```javascript
prependView(v: ViewStream, query: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| v | (required) | ViewStream | The child ViewStream instance to be prepended to this (parent) ViewStream. |
| query | undefined | String | When added, ViewStream will attempt to append as the first child of the selector element. |

##### Description

The same as appendView, but adds the element at the beginning of the root element of the parent ViewStream.

---

#### ViewStream.appendViewAfter

> Rendering

##### Signature

```javascript
appendViewAfter(v: ViewStream, query: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| v | undefined | ViewStream | The nested ViewStream will be added to this ViewStream. |
| query | undefined | String | Allows the ViewStream to be appended to a child element of the ViewStream. |

##### Description

Inserts the child ViewStream instance into the parent's DOM immediately after the element matched by query.

If no query is provided, it behaves similarly to appendView, appending to the parent's root.

This is useful for precise DOM ordering among siblings.

---

### Rendering hooks

#### ViewStream.onRendered

> Rendering hooks

##### Signature

```javascript
onRendered()
```

##### Description

This method is called immediately after the root element has been added to the DOM and before another requestAnimationFrame is called.

Nested child ViewStream instances are added here.

[SEE NESTING EXAMPLE]

---

#### ViewStream.disposeViewStream

> Rendering hooks

##### Signature

```javascript
disposeViewStream()
```

##### Description

Disposes the entire nested ViewStream, cascading from the bottom of the nested chain and removing instances until no children ViewStreams remain.

The instance notifies all of its children, and those children cascade down and notify their children to remove from the DOM and from memory.

Children unsubscribe so that the parent is aware that it no longer has any nested children instances.

When all children have been removed, the instance removes itself from the DOM and from memory.

See Nesting Example.

---

### Selecting

#### ViewStream.el$

> Selecting

##### Signature

```javascript
el$(sel: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| sel | (required) | String | The String selector of the element. |

##### Description

Creates a non-reference selector, **chainable** with convenience methods, scoped to the contents of the ViewStream’s HTML element.

One of Spyne’s key features is non-referenced instances. Selectors do not create a reference to an element. This allows for efficient memory management, which is critical for applications.

**Accessors**: el always resolves to a single element and els always resolves to an Array — singular and plural, with no other shapes to handle.

**Class methods**: addClass, removeClass, setClass, toggleClass, and addAnimClass apply to every matched element and return the selector, so calls can be chained.

el$ uses the root [vsid] data attribute.

---

#### ViewStream.el$.el

> Selecting

##### Signature

```javascript
el$(sel: String).el
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| sel | (required) | String | The String selector, scoped to the ViewStream’s root element. |

##### Description

Always resolves to a single element: the matched element, or the first element when the selector matches several (a warning is logged in debug mode).

Returns null when nothing matches, mirroring querySelector. Use els for the full list of matches.

---

#### ViewStream.el$.els

> Selecting

##### Signature

```javascript
el$(sel: String).els
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| sel | (required) | String | The String selector, scoped to the ViewStream’s root element. |

##### Description

All matched elements as an Array — empty when nothing matches.

Array methods such as map, filter, and find are available directly.

---

#### ViewStream.el$.arr

> Selecting

##### Signature

```javascript
el$(sel: String).arr
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| sel | (required) | String | An element within the ViewStream's root element. |

##### Description

The matched elements as an Array. Legacy alias of els — new code should prefer els.

---

#### ViewStream.el$.length

> Selecting

##### Signature

```javascript
el$(sel: String).length
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| sel | (required) | String | The String selector, scoped to the ViewStream’s root element. |

##### Description

The number of elements matched by the selector.

---

#### ViewStream.el$.setActiveItem

> Selecting

##### Signature

```javascript
el$(sel: String).setActiveItem(c: Class, elSel: HTML Element | String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| c | (required) | String | The active class |
| elSel | (required) | HTML Element \| String | HTML Element or CSS Selector |

##### Description

Removes the class from every matched element, then adds it to the one element identified by elSel.

The element is matched by identity, so only the exact node activates — duplicate siblings with identical markup are unaffected. This is the convenience method for active and selected states in lists, menus, and tabs.

---

#### ViewStream.el$.exists

> Selecting

##### Signature

```javascript
el$(sel: String).exists
```

##### Description

Returns true when the selector matches at least one element.

---

### Events & Data

#### ViewStream.broadcastEvents

> Events & Data

##### Signature

```javascript
broadcastEvents()
```

##### Description

The broadcastEvents method returns a nested array of selector-event pairs.

Each array pair specifies which ViewStream internal element events are captured by either the UI or Route Channel.

Captured events are then emitted as observable ChannelPayloads, enabling efficient event-driven UI synchronization.

Click here for the complete list of supported UI events.

See the examples section for usage of this method.

**Under the hood**: Both UI and Route Channels utilize RxJS's fromEvent method to efficiently handle event listener attachment and removal.

---

#### UIEvents that can be added to the broadcastEvents methods

This is events that can be added as an event to a ViewStream’s broadcastEvents method

###### Common UI Events

| Common UI Events | Common UI Actions |
| --- | --- |
| click | CHANNEL_UI_CLICK_EVENT |
| keydown | CHANNEL_UI_KEYDOWN_EVENT |
| keyup | CHANNEL_UI_KEYUP_EVENT |
| touchstart | CHANNEL_UI_TOUCHSTART_EVENT |
| touchmove | CHANNEL_UI_TOUCHMOVE_EVENT |
| touchend | CHANNEL_UI_TOUCHEND_EVENT |
| touchcancel | CHANNEL_UI_TOUCHCANCEL_EVENT |
| input | CHANNEL_UI_INPUT_EVENT |
| change | CHANNEL_UI_CHANGE_EVENT |
| submit | CHANNEL_UI_SUBMIT_EVENT |
| focus | CHANNEL_UI_FOCUS_EVENT |
| blur | CHANNEL_UI_BLUR_EVENT |
| mousedown | CHANNEL_UI_MOUSEDOWN_EVENT |
| mouseup | CHANNEL_UI_MOUSEUP_EVENT |
| mousemove | CHANNEL_UI_MOUSEMOVE_EVENT |
| mouseenter | CHANNEL_UI_MOUSEENTER_EVENT |
| mouseleave | CHANNEL_UI_MOUSELEAVE_EVENT |
| mouseout | CHANNEL_UI_MOUSEOUT_EVENT |
| mouseover | CHANNEL_UI_MOUSEOVER_EVENT |
| animationstart | CHANNEL_UI_ANIMATIONSTART_EVENT |
| animationend | CHANNEL_UI_ANIMATIONEND_EVENT |
| animationiteration | CHANNEL_UI_ANIMATIONITERATION_EVENT |
| pause | CHANNEL_UI_PAUSE_EVENT |
| play | CHANNEL_UI_PLAY_EVENT |
| playing | CHANNEL_UI_PLAYING_EVENT |
| transitionstart | CHANNEL_UI_TRANSITIONSTART_EVENT |
| transitionend | CHANNEL_UI_TRANSITIONEND_EVENT |

###### Other UI Events

| Other UI Events | Other UI Actions |
| --- | --- |
| abort | CHANNEL_UI_ABORT_EVENT |
| animationcancel | CHANNEL_UI_ANIMATIONCANCEL_EVENT |
| beforeinput | CHANNEL_UI_BEFOREINPUT_EVENT |
| beforeunload | CHANNEL_UI_BEFOREUNLOAD_EVENT |
| canplay | CHANNEL_UI_CANPLAY_EVENT |
| canplaythrough | CHANNEL_UI_CANPLAYTHROUGH_EVENT |
| compositionend | CHANNEL_UI_COMPOSITIONEND_EVENT |
| compositionstart | CHANNEL_UI_COMPOSITIONSTART_EVENT |
| contextmenu | CHANNEL_UI_CONTEXTMENU_EVENT |
| copy | CHANNEL_UI_COPY_EVENT |
| cuechange | CHANNEL_UI_CUECHANGE_EVENT |
| cut | CHANNEL_UI_CUT_EVENT |
| dblclick | CHANNEL_UI_DBLCLICK_EVENT |
| domcontentloaded | CHANNEL_UI_DOMCONTENTLOADED_EVENT |
| dragend | CHANNEL_UI_DRAGEND_EVENT |
| dragover | CHANNEL_UI_DRAGOVER_EVENT |
| dragstart | CHANNEL_UI_DRAGSTART_EVENT |
| drop | CHANNEL_UI_DROP_EVENT |
| durationchange | CHANNEL_UI_DURATIONCHANGE_EVENT |
| emptied | CHANNEL_UI_EMPTIED_EVENT |
| ended | CHANNEL_UI_ENDED_EVENT |
| enterpictureinpicture | CHANNEL_UI_ENTERPICTUREINPICTURE_EVENT |
| error | CHANNEL_UI_ERROR_EVENT |
| formdata | CHANNEL_UI_FORMDATA_EVENT |
| fullscreenchange | CHANNEL_UI_FULLSCREENCHANGE_EVENT |
| fullscreenchange | CHANNEL_UI_FULLSCREENCHANGE_EVENT |
| fullscreenerror | CHANNEL_UI_FULLSCREENERROR_EVENT |
| fullscreenerror | CHANNEL_UI_FULLSCREENERROR_EVENT |
| gamepadconnected | CHANNEL_UI_GAMEPADCONNECTED_EVENT |
| gamepaddisconnected | CHANNEL_UI_GAMEPADDISCONNECTED_EVENT |
| gotpointercapture | CHANNEL_UI_GOTPOINTERCAPTURE_EVENT |
| hashchange | CHANNEL_UI_HASHCHANGE_EVENT |
| leavepictureinpicture | CHANNEL_UI_LEAVEPICTUREINPICTURE_EVENT |
| load | CHANNEL_UI_LOAD_EVENT |
| loadeddata | CHANNEL_UI_LOADEDDATA_EVENT |
| loadedmetadata | CHANNEL_UI_LOADEDMETADATA_EVENT |
| loadend | CHANNEL_UI_LOADEND_EVENT |
| loadstart | CHANNEL_UI_LOADSTART_EVENT |
| lostpointercapture | CHANNEL_UI_LOSTPOINTERCAPTURE_EVENT |
| offline | CHANNEL_UI_OFFLINE_EVENT |
| online | CHANNEL_UI_ONLINE_EVENT |
| paste | CHANNEL_UI_PASTE_EVENT |
| pointercancel | CHANNEL_UI_POINTERCANCEL_EVENT |
| pointerdown | CHANNEL_UI_POINTERDOWN_EVENT |
| pointerenter | CHANNEL_UI_POINTERENTER_EVENT |
| pointerleave | CHANNEL_UI_POINTERLEAVE_EVENT |
| pointermove | CHANNEL_UI_POINTERMOVE_EVENT |
| pointerout | CHANNEL_UI_POINTEROUT_EVENT |
| pointerover | CHANNEL_UI_POINTEROVER_EVENT |
| pointerup | CHANNEL_UI_POINTERUP_EVENT |
| popstate | CHANNEL_UI_POPSTATE_EVENT |
| progress | CHANNEL_UI_PROGRESS_EVENT |
| ratechange | CHANNEL_UI_RATECHANGE_EVENT |
| removetrack | CHANNEL_UI_REMOVETRACK_EVENT |
| resize | CHANNEL_UI_RESIZE_EVENT |
| scroll | CHANNEL_UI_SCROLL_EVENT |
| seeked | CHANNEL_UI_SEEKED_EVENT |
| seeking | CHANNEL_UI_SEEKING_EVENT |
| select | CHANNEL_UI_SELECT_EVENT |
| selectend | CHANNEL_UI_SELECTEND_EVENT |
| selectionchange | CHANNEL_UI_SELECTIONCHANGE_EVENT |
| selectstart | CHANNEL_UI_SELECTSTART_EVENT |
| speechend | CHANNEL_UI_SPEECHEND_EVENT |
| speechstart | CHANNEL_UI_SPEECHSTART_EVENT |
| stalled | CHANNEL_UI_STALLED_EVENT |
| suspend | CHANNEL_UI_SUSPEND_EVENT |
| timeupdate | CHANNEL_UI_TIMEUPDATE_EVENT |
| track | CHANNEL_UI_TRACK_EVENT |
| transitioncancel | CHANNEL_UI_TRANSITIONCANCEL_EVENT |
| unload | CHANNEL_UI_UNLOAD_EVENT |
| visibilitychange | CHANNEL_UI_VISIBILITYCHANGE_EVENT |
| voicechanged | CHANNEL_UI_VOICECHANGED_EVENT |
| volumechange | CHANNEL_UI_VOLUMECHANGE_EVENT |
| vrdisplayactivate | CHANNEL_UI_VRDISPLAYACTIVATE_EVENT |
| vrdisplayblur | CHANNEL_UI_VRDISPLAYBLUR_EVENT |
| vrdisplayconnect | CHANNEL_UI_VRDISPLAYCONNECT_EVENT |
| vrdisplaydeactivate | CHANNEL_UI_VRDISPLAYDEACTIVATE_EVENT |
| vrdisplaydisconnect | CHANNEL_UI_VRDISPLAYDISCONNECT_EVENT |
| vrdisplayfocus | CHANNEL_UI_VRDISPLAYFOCUS_EVENT |
| vrdisplaypointerrestricted | CHANNEL_UI_VRDISPLAYPOINTERRESTRICTED_EVENT |
| vrdisplaypointerunrestricted | CHANNEL_UI_VRDISPLAYPOINTERUNRESTRICTED_EVENT |
| vrdisplaypresentchange | CHANNEL_UI_VRDISPLAYPRESENTCHANGE_EVENT |
| waiting | CHANNEL_UI_WAITING_EVENT |
| webglcontextlost | CHANNEL_UI_WEBGLCONTEXTLOST_EVENT |
| webglcontextrestored | CHANNEL_UI_WEBGLCONTEXTRESTORED_EVENT |
| webkitmouseforcechanged | CHANNEL_UI_WEBKITMOUSEFORCECHANGED_EVENT |
| webkitmouseforcedown | CHANNEL_UI_WEBKITMOUSEFORCEDOWN_EVENT |
| webkitmouseforceup | CHANNEL_UI_WEBKITMOUSEFORCEUP_EVENT |
| webkitmouseforcewillbegin | CHANNEL_UI_WEBKITMOUSEFORCEWILLBEGIN_EVENT |
| wheel | CHANNEL_UI_WHEEL_EVENT |

#### ViewStream.sendInfoToChannel

> Events & Data

##### Signature

```javascript
sendInfoToChannel(channelName: String, pl: Object = {}, action: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | Name of existing Channel. |
| pl | (required) | Object | Payload object containing data. |
| action | undefined | String | Action label that points to a channel method. |

##### Description

Sends data to custom channels, which allows that channel to share the data with all ViewStream and Custom Channel instances.

See ThreeJS Example.

---

#### ViewStream.addChannel

> Events & Data

##### Signature

```javascript
addChannel(channelName: String, skipFirst: Boolean = false)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| ChannelName | (required) | String | The Channel name. |
| skipFirst | false | Boolean | Disregards the first channel Action. Useful for avoiding race conditions. |

##### Description

Subscribes to a channel, which automatically uses ActionListeners to wire to local methods.

Adding the channel makes all action labels and their payloads accessible using the addActionListener method.

---

#### ViewStream.addActionListeners

> Events & Data

##### Signature

```javascript
addActionListeners()
```

##### Description

Wires Behavior to Logic by matching a Channel Action's label and routing the payload to the paired instance method.

Each pair is structured as [CHANNEL_ACTION, methodName, filter]. The action label and method are required; the filter is optional.

Channel actions can be matched exactly or with wildcard glob patterns (e.g., 'CHANGE_*' matches 'CHANGE_VIEW', 'CHANGE_DATA', and any other action starting with 'CHANGE_').

The optional ChannelPayloadFilter further refines which payloads with a matching action label reach the method, calling the method only when the filter returns true.

---

## DomElement

### New Instance

#### DomElement.constructor

> New Instance

##### Signature

```javascript
constructor()
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| props | {} | Object | Contains all of the properties used to define the element. |
| └─tagName | div | String | props.tagName |
| └─[Attributes] | undefined | [ class ,  dataset ] etc. | [ class ,  dataset ] etc. |
| └─template | undefined | HTML \| String \| String Literal | HTML \| String \| String Literal |
| └─data | undefined | Object \| Array \| String | Object \| Array \| String |

##### Description

DomElement is used for basic HTML and text content generation using ViewStream's constructor interface.

**Behavior**

- Generates a top-level DOM element based on tagName and [Attributes].
- Renders HTML or text content via template and data.
- Excludes channel or trait functionality; use ViewStream if additional reactive features are needed.

---

### Render

#### DomElement.render

> Render

##### Signature

```javascript
render()
```

##### Description

renders the element as a DocumentFragment

---

## DomElementTemplate

### New Instance

#### DomElementTemplate.constructor

> New Instance

##### Signature

```javascript
constructor(template: HTML Template | String, data: Object | Array | String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| template | undefined | HTML \| String \| String Literal | A mustache-style template containing {{variable}} placeholders. Placeholders are replaced by corresponding values from the data argument. |
| data | undefined | Object \| Array \| String | The values used to populate placeholders. Most commonly an object whose keys match the placeholder names. Arrays at the root work with the bare-array shorthand syntax. A primitive string passes through unchanged. |

##### Description

**DomElementTemplate** is SpyneJS's template engine. It takes a template string with mustache-style placeholders and a data object, and produces either an HTML string or a DocumentFragment ready to mount into the DOM.

Templates support variable interpolation, dot-notation property access, array iteration, object sections as conditional wrappers, and one level of nested array iteration. Logic is intentionally not supported — no if/else, no computed expressions, no custom helpers. Decisions and data shaping happen in SpyneTrait methods, not in the template.

Template HTML and interpolated values are sanitized by default; no configuration is required. Bracket count is not significant — {{key}} and {{{key}}} behave identically, because protection doesn't depend on template syntax.

The security posture is decided once per application, in SpyneApp.init: mode selects the sanitization posture (app for production, richtext for CMS and authoring tools), and pairing it with strict: true — the recommended production posture — adds Trusted Types enforcement at the DOM-sink layer. See **Security Configuration** under SpyneApp for the full set of options.

**Templates are data files, not code.** A SpyneJS template is a declarative description of how data maps to DOM — it does not contain logic, decisions, or computation. SpyneJS enforces this by design: the engine has no syntax for it. The constructs below appear in other template engines but are deliberately omitted here, because every one of them belongs in a SpyneTrait or a ChannelPayloadFilter where logic lives. Each has an idiomatic replacement:

**Inverted sections** ({{^key}}) — shape the data so the section you want renders naturally, or emit a placeholder from a SpyneTrait.

**If/else and conditional expressions** — use object-section-as-conditional, or resolve the condition in a SpyneTrait and expose a resolved object.

**Computed expressions and arithmetic** — pre-compute in a SpyneTrait. The auto-injected {{loopNum}} handles 1-based indexing.

**Custom helpers and filters** — derived values are computed in SpyneTraits before reaching the template.

**Partials and includes** — composition happens at the ViewStream level. Nested ViewStream instances are SpyneJS's mechanism for reusable UI fragments, with lifecycle semantics built in.

**Dynamic tag names** (e.g. &lt;h{{level}}&gt;) — use the flag-conditional pattern. Pre-compute a flag (e.g., levelIs2) and use object sections to emit the appropriate tag.

**Deeper than one-level nesting** — restructure into nested ViewStream instances.

---

### Render

#### DomElementTemplate.renderToString

> Render

##### Signature

```javascript
renderToString()
```

##### Description

Returns the rendered template as a string of HTML. Use when the result will be assigned to innerHTML, written to a buffer, sent over the network, or otherwise consumed as text.

For attaching the result to the live DOM directly, prefer renderDocFrag — it returns a DocumentFragment that the browser can insert without re-parsing.

---

#### DomElementTemplate.renderDocFrag

> Render

##### Signature

```javascript
renderDocFrag()
```

##### Description

Returns the rendered template as a DocumentFragment ready for insertion into the DOM via appendChild, prepend, or any node-insertion API.

DocumentFragments insert without triggering the parser pass that innerHTML assignment requires, which is faster and avoids re-creating any event listeners attached to the surrounding DOM.

---

### Template Syntax

#### DomElementTemplate · variableExpression

> Template Syntax

##### Overview

{{key}} is replaced by the value at key in the data object. The value is rendered as-is, without HTML escaping at the template layer.

Triple-bracket form {{{key}}} is accepted and behaves identically — the engine normalizes triple-brackets to double-brackets at construction time. Canonical SpyneJS style uses double-brackets.

---

#### DomElementTemplate · dotNotationPropertyAccess

> Template Syntax

##### Overview

{{a.b.c}} walks the data object along the dot path. There is no depth limit and no need for section wrappers — a placeholder can reach into any level of the data structure directly.

Use dot notation when accessing a single nested value. Use a section ({{#obj}}...{{/obj}}) when rendering multiple values from the same nested object.

---

#### DomElementTemplate · loopingThroughAStringArray

> Template Syntax

##### Overview

When the array elements are objects, their properties are accessible by name inside the section — {{name}}, {{role}}, etc. — without dot-prefixing.

Properties from the outer scope remain accessible inside the section. Variables defined outside the loop can still be interpolated within it.

---

#### DomElementTemplate · loopingThroughAnObjectArray

> Template Syntax

##### Overview

When the array elements are objects, their properties are accessible by name inside the section — {{name}}, {{role}}, etc. — without dot-prefixing.

Properties from the outer scope remain accessible inside the section. Variables defined outside the loop can still be interpolated within it.

---

#### DomElementTemplate · bareArrayShorthandAtRoot

> Template Syntax

##### Overview

When the data passed to the constructor is itself an array, the bare {{#}}...{{/}} syntax iterates it. No outer key is needed — the data IS the iteration target.

Useful when the template's job is simply to render a list and the caller already has the items as a flat array.

---

#### DomElementTemplate · oneLevelOfNestedArrayIteration

> Template Syntax

##### Overview

An inner array section works inside an outer array section. {{#rows}}...{{#cells}}...{{/cells}}...{{/rows}} renders tabular and group-of-groups data without requiring the developer to pre-render anything to a string.

Outer-scope variables remain accessible from within the inner loop — {{rowLabel}} resolves per-iteration in the outer scope while the inner section runs.

Deeper nesting is intentionally unsupported. Three-level templates ({{#a}}{{#b}}{{#c}}...{{/c}}{{/b}}{{/a}}) log a debug warning and strip the third-level tags. Use nested ViewStream instances for hierarchy beyond one level — deep hierarchy in templates usually signals that the hierarchy deserves its own lifecycle.

---

#### DomElementTemplate · numberLoopItems

> Template Syntax

##### Overview

{{loopIndex}} (0-based) and {{loopNum}} (1-based) are auto-injected inside every array section — the position arrives with the loop, so your data never needs to carry index properties just for rendering.

Use them for visible numbering, accessibility labels, alternating-row classes, or any case where an element's position matters to the rendering.

---

#### DomElementTemplate · conditionalShowHideLoopContent

> Template Syntax

##### Overview

To show or hide a block of markup, wrap it in an object section: {{#obj}}...{{/obj}} renders once when obj is truthy, and produces no output at all — including no wrapper tags — when the key is absent or falsy. Inside the section, the object's properties are accessible without the key prefix.

This is the template's conditional: instead of an if-statement in markup, the data decides. Omit the key and the entire block, wrapper element included, never renders — which keeps templates logic-less while still supporting optional content, optional wrappers, and variant layouts driven by pre-computed flags.

---

## Channel

### New Instance

#### Channel.constructor

> New Instance

##### Signature

```javascript
constructor(channelName: String, props: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | A unique identifier used by ViewStream and custom Channel instances for accessing the Channel via getChannel. |
| props | {} | Object | Holds all of the properties for the Channel instance. |
| └─replay | false | Boolean | Determines if the Channel "replays" the last payload for new subscribers. |
| └─traits | [] | Array | List of SpyneTrait instances; their methods become local methods of the Channel. |

##### Description

The constructor initializes a new Channel instance and sets up a dedicated RxJS Subject, accessible via the instance's obs$ property.

**replay Property**: This is an important behavioral feature, and determines if new subscribers receive the last, 'cached' ChannelPayload (also determines if **obs$** is an RxJS Subject or a ReplaySubject).

**What it Does**:

**ChannelPayloads are emitted when**:

**ViewStream and Event Integration**:

**SpyneTrait Integration**:

- Emits: Persistent streams of observable data known as ChannelPayloads.
- Merges and Subscribes to: Multiple channel data streams for precise synchronization of UX and application behaviors.
- Registers: Actions specifically designed to connect ("wire") payloads to local methods.
- Extends: RxJS Subjects, providing access to the full RxJS library for creating custom observables and advanced stream management.
- Filtered events from subscribed-to channels trigger actions.
- Typically used for edge cases and third-party libraries, local Channel methods can be called from a ViewStream's sendInfoToChannel method.
- The local obs$ instance is extended via the RxJS library.
- Events: Captures events emitted by the three Event Channels.
- ViewStream Information: Receives observable data from ViewStream's sendInfoToChannel method.
- Adds Logic: By binding pure functions from SpyneTraits as local methods.

---

### Transmit Data

#### Channel.sendChannelPayload

> Transmit Data

##### Signature

```javascript
sendChannelPayload(action: String, payload: Object, srcElement: Object = {}, event: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| action | (required) | String | Label identifying the action type (must match an entry in addRegisteredActions). |
| payload | (required) | Object | The data object to emit as part of the ChannelPayload. |
| srcElement | {} | Object | (Optional) DOM element that triggered the event, used in UI interactions. |
| event | {} | UIEvent | (Optional) Original DOM event object, such as MouseEvent or InputEvent. |

##### Description

This method is the primary way to emit a ChannelPayload from a Channel instance.

Under the hood, it constructs a new ChannelPayload object and pushes it through the Channel's internal observable *obs$.next(new ChannelPayload(...))*.

**What It Does**:

- Creates a consistent, immutable ChannelPayload.
- Emits the payload to all active subscribers.
- Triggers any matching logic registered via addRegisteredActions.

---

#### Channel.getChannel

> Transmit Data

##### Signature

```javascript
getChannel(channelName: String, payloadFilter: ChannelPayloadFilter)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | The name of the registered Channel to access. |
| payloadFilter | undefined | ChannelPayloadFilter | Optional filter to limit which event payloads are received. |

##### Description

Retrieves a registered Channel by its name, and returns its stream (called an observable) of ChannelPayload objects.

**Filtering**Adding a ChannelPayloadFilter allows precise retrieval of specific events.

**RxJS**Behind the scenes, this is powered by RxJS Subjects, and accessed in the Channel property, **obs$**.Knowledge of RxJS is advantageous but not at all necessary to using the Channel system.

---

#### Channel.mergeChannels

> Transmit Data

##### Signature

```javascript
mergeChannels(channelsArr: String, emitOnce: Boolean)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelsArr | (required) | Array of string or Observable | Array of channel names (strings) or Channel streams (Observables) via getChannel. |
| emitOnce | true | Boolean | If true, emits once when all sources emit (snapshot). If false, continuously emits whenever any source updates (live stream). |

##### Description

The mergeChannels method combines multiple channels into a single stream.

It supports two modes:

**Emission shape**In both modes, each emission is a keyed object — one key per entry in channelsArr, whose value is that channel’s full ChannelPayload. String entries are keyed by the channel name, so a merged payload is read as e['CHANNEL_X'].payload. Observable entries are keyed by the channel name when it can be resolved from the stream, falling back to channel_&lt;index&gt;.

- emitOnce = true (default): Emits once when all sources have emitted at least one value, then completes.
- emitOnce = false: Emits continuously whenever any source emits a new value, once every source has emitted at least once.

---

#### Channel.addRegisteredActions

> Transmit Data

##### Signature

```javascript
addRegisteredActions()
```

##### Description

The addRegisteredActions() method defines what action strings a Channel instance should accept and respond to.

It supports both pure label registration and action-to-method wiring. This enables debugging, consistent naming, and dynamic method invocation when an action is received.

**Why register Actions?**

- Enforce Consistency: Avoid typos and action mismatches across your app logic.
- Debugger Integration: Spyne's console debugger will highlight unregistered actions or typos when logging ChannelPayloads.
- Auto-Wire Methods: Array pairs of ["Action", "method"] allow ViewStreams to trigger those methods via the sendInfoToChannel method.

---

#### Channel.onViewStreamInfo

> Transmit Data

##### Signature

```javascript
onViewStreamInfo(obs: Object)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| obs | {action, payload, srcElement} | Object | ViewStreamPayload |

##### Description

This method is used inside a Channel instance to respond to information passed explicitly from a ViewStream using the sendInfoToChannel() method.

If the incoming payload includes a registered action, any method associated with that action will be called automatically.

This enables direct, context-aware communication from ViewStream components to Channels — typically for custom UI interaction, layout info, analytics signals, or contextual metadata.

**Notes**

- This method acts as the entry point for Channel-to-ViewStream communication when triggered manually from within a ViewStream instance.
- Useful for building real-time layouts, dynamic routing, analytics tracking, or parent-child component messaging.

---

### LifeCycle Hooks

#### Channel.onRegistered

> LifeCycle Hooks

##### Signature

```javascript
onRegistered()
```

##### Description

The onRegistered lifecycle method runs **immediately after the Channel has been fully initialized and registered**.

This is where you can customize its behavior, subscribe to other channels, or bind logic using RxJS or SpyneTrait utilities.

**When It's Called**

**Use Cases**

- After the Channel is created and registered by the application.
- After all default and custom actions have been added.
- Before any data begins flowing (ideal for setup).
- Subscribe to other channels: Use getChannel(name) to listen to UI, Route, or custom channels.
- Bind logic from SpyneTraits: Attach parsing or transformation functions to handle incoming payloads.
- Initialize reactive behaviors: Use RxJS operators like filter, mergeMap, or combineLatestWith to wire up reactive data pipelines.

---

## ChannelPayload

### New Instance

#### ChannelPayload.constructor

> New Instance

##### Signature

```javascript
constructor(channelName: String, action: String, payload: Object, srcElement: Object, event: UIEvent)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | Name of the channel emitting the payload. |
| action | (required) | String | Action label used to filter and route logic. |
| payload | (required) | Object | Custom data (or user event dataset if broadcast from ViewStream). |
| srcElement | {} | Object | Reference to the DOM element that triggered the event (if applicable). |
| event | {} | UIEvent | Native event object from the browser (e.g., click, input). |

##### Description

ChannelPayload provides a consistent interface that transmits all Channel info.

**Overview**

**Why it Matters**

- They are immutable: frozen in memory for consistent, reference-safe communication across ViewStream and Channel instances.
- Each payload includes context, action, data, and event metadata — allowing developers to filter and respond with precision.
- Immutability: Enables efficient, cross-component event handling by safely sharing references to data.
- Action Filtering: Action labels are matched to relevant methods.
- DOM Context: Includes the triggering DOM element (srcElement) and original browser event (event) for fine-grained control.

---

### Methods

#### ChannelPayload.clone

> Methods

##### Signature

```javascript
clone()
```

##### Description

Payload objects are immutable, so in order to use a payload from a local instance, the clone method can be used to create a copy.

---

## ChannelPayloadFilter

### New Instance

#### ChannelPayloadFilter.constructor

> New Instance

##### Signature

```javascript
constructor(selector: selector?: string | string[], filters?: Object)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| selector | (optional) | String \| Array | A selector (or list of selectors) matched against the event target within a ViewStream's DOM. This is typically used only when filtering UI events from the Event Channels (CHANNEL_UI, CHANNEL_ROUTE, or CHANNEL_WINDOW). |
| filters | {} | Object | An object of filtering conditions applied to the ChannelPayload's properties: action, payload, event, and srcElement. |
| └─debugLabel | undefined | Boolean | If true, logs filtering results to the console for easier debugging. |

##### Description

**Because Channels are open-ended, persistent streams of ChannelPayload data**, each carrying a wide variety of information over time, it's essential to narrow the stream for individual ViewStream and custom Channel instances.

**ChannelPayloadFilter enables each Channel or ViewStream instance to respond only to the specific data it cares about**, allowing developers to isolate behavior, improve performance, and keep reactive logic clean and manageable.

**Overview**ChannelPayloadFilter allows you to selectively respond to payloads by matching against one or more of the following properties:

**Behavior**

**Event Channels vs. Custom Channels**

- action — typically a string like "CHANNEL_UI_CLICK_EVENT".
- payload — the actual data carried by the event (can be anything).
- event — the raw DOM event, only available for UI/window/route events.
- srcElement — a description of the event target (e.g. { tagName, id, class }), typically used with selectors.
- selector — shorthand filter based on srcElement fields (used only if the payload came from an Event Channel).
- If the first argument is an object, it is treated as the filters object only.
- If the first argument is a string or array, it is interpreted as a selector used to match the srcElement from the payload.
- Use selectors only when dealing with payloads from CHANNEL_UI, CHANNEL_ROUTE, or CHANNEL_WINDOW, as these include DOM event targets.
- For custom Channels, ChannelFetch, or logic-driven payloads, the payload might not include event or srcElement, and filters should focus on action or payload.

---

## ChannelFetch

### New Instance

#### ChannelFetch.constructor

> New Instance

##### Signature

```javascript
constructor(channelName: String, props: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| channelName | (required) | String | A unique name to identify and access the Channel via getChannel(). |
| props | (required) | Object | Holds all of the properties for the Channel instance. |
| └─url | (required) | URL | The URL for the Fetch request. |
| └─map | undefined | Function | Optional mapping function to customize the response before it's emitted. |
| └─responseType | json | json \| text \| arrayBuffer \| blob \| formData | Sets the expected response content type. |
| └─[Fetch API Options] | Default Fetch Request | String \| Objects | All valid fetch options like method, headers, body, mode, etc. |
| └─disableSanitize | false | Boolean | Allows unsafe tags in a data source when set to true (for data considered secure) |
| └─pause | false | Boolean | Prevents the fetch from executing until explicitly triggered. |
| └─debug | false | Boolean | Logs request/response lifecycle to the console. |

##### Description

ChannelFetch extends the Channel class by automatically triggering fetch requests and returning the response through a standardized ChannelPayload.

This channel can be extended, but it is typically interacted with by sending requests and returning responses via ChannelPayloads.

Every fetch outcome enters the channel system as a conformed ChannelPayload — a success under the response action, a failure under the error action. Both action labels are derived from the channel’s registered name and are registered alongside the channel’s other actions, so both participate in action validation and can be narrowed with addActionListeners and ChannelPayloadFilter.

**Requests**Unless paused, the fetch request is sent when created.Future requests or first requests for paused instances are sent via the "**{CHANNEL_NAME}_REQUEST_EVENT**" action (the generic "**CHANNEL_FETCH_REQUEST_EVENT**" label is also registered) sent via sendInfoToChannel.

**Response**Responses are cached and returned with the "**{CHANNEL_NAME}_RESPONSE_EVENT**" action label.The optional map function conforms the response data before it is emitted.

**Error**Fetch failures are returned with the "**{CHANNEL_NAME}_ERROR_EVENT**" action label.A failure is any of: a rejected fetch (network failure), a non-OK HTTP response (4xx/5xx), an unparseable response body, an unsupported responseType, or a map function that throws. The map function is not called for error payloads.

The error payload is a conformed, flat object with filterable properties:

Because ChannelFetch caches its last payload for late subscribers, an error payload becomes the cached payload until a subsequent request succeeds.

- isChannelFetchError: Always true; discriminates framework fetch errors from response data.
- errorType: One of FETCH_HTTP_ERROR, FETCH_RESPONSE_PARSE_ERROR, FETCH_UNSUPPORTED_RESPONSE_TYPE, FETCH_UNKNOWN_ERROR.
- message: Human-readable description of the failure.
- status / statusText: HTTP status details, when a response was received.
- url / channelName / responseType: The request context.
- rawBodyPreview: The response body, truncated to 500 characters.
- originalErrorMessage: The message of the underlying error, when one exists.

---

## ChannelFetchUtil

### New Instance

#### ChannelFetchUtil.constructor

> New Instance

##### Signature

```javascript
constructor(options: Object, subscriber: Function)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| options | (required) | Object | Fetch configuration settings. |
| └─url | (required) | URL | The request URL for the fetch call. |
| └─map | undefined | Function | A function to modify the response before it's returned. |
| └─responseType | json | json \| text \| arrayBuffer \| blob \| formData | Sets how the fetch response will be parsed. |
| └─[Fetch API Options] | Base Fetch Options | Object | All valid fetch options like method, headers, body, mode, etc. |
| └─debug | false | Boolean | Logs fetch request and response to the console. |
| subscriber | (required) | Function | Callback executed when the fetch completes. Receives either the parsed (and mapped) response or, on failure, the conformed error payload. |

##### Description

ChannelFetchUtil is an internal utility used by ChannelFetch and custom implementations. It returns an observable that wraps a configured Fetch API call.

This makes it ideal for:

**Error conforming**The observable never errors out. Every failure — a rejected fetch, a non-OK HTTP response, an unparseable body, an unsupported responseType, or a throwing map function — is caught and conformed into a flat error payload (marked with isChannelFetchError: true and carrying errorType, message, status, statusText, url, rawBodyPreview) that is delivered to the subscriber through the same next path as a successful response.The map function is only applied to successful responses. ChannelFetch uses this discriminator to route error payloads to its "**{CHANNEL_NAME}_ERROR_EVENT**" action.

- Creating testable, standalone fetch logic.
- Reusing logic across channels or custom fetch setups.
- Integrating advanced stream behaviors (like retry, debounce, etc.).

---

## SpyneTrait

### New Instance

#### SpyneTrait.constructor

> New Instance

##### Signature

```javascript
constructor(parentContext: ViewStream | Channel instance, prefix$: String)
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| parentContext | (required) | ViewStream \| Channel | The instance to which functions will be bound. |
| prefix$ | (required) | String | String prepended to all methods to maintain consistency. |

##### Description

SpyneTraits improve maintainability by allowing logic to be organized, tested, and shared between ViewStream and Channel instances.

What SpyneTraits Provide:

- Pure Function Encapsulation: Write logic in isolated, testable functions with no side effects.
- Method Binding: Functions are auto-bound to parentContext (ViewStream or Channel) and namespaced using prefix$.
- Code Organization: Keeps application logic clean and modular by separating behavior from structure and event flow.
- RamdaJS Integration: Built-in access to functional utilities like compose, map, filter, etc., using the RamdaJS library.

---

## SpynePlugin

### New Instance

#### SpynePlugin.constructor

> New Instance

##### Signature

```javascript
constructor(props: Object = {})
```

##### Parameters

| Parameter | Default | Type(s) | Description |
| --- | --- | --- | --- |
| name | (required) | String | The name of the plugin. |
| props | {} | Object | Holds all of the properties for the plugin instance. |
| └─pluginName | (required) | String | The unique identifier for the plugin. |
| └─pluginMethods | undefined | Object | Methods exposed by the plugin to be added to the application. |

##### Description

SpynePlugin allows developers to create shareable ViewStream components, Channels, SpyneTraits and Themes.

---

#### SpynePlugin.onRegistered

> New Instance

##### Signature

```javascript
onRegistered()
```

##### Description

Plugin hook when all plugin channels have been registered.

---

#### SpynePlugin.onRendered

> New Instance

##### Signature

```javascript
onRendered()
```

##### Description

Plugin hook when the plugin's HTML element has been added to the DOM.

---