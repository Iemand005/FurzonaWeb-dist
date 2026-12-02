

/**
 * @param {HTMLElement} content
 * @param {string} id
 */
function Tab(content, id) {
	this.content = document.createElement("section");
	this.content.className = "tab-page";
	this.content.id = id;
	this.content.setAttribute("role", "tabpanel");

	if (content) this.content.appendChild(content);

	this.button = null;
	this.onActivate = null;
	this.activated = false;
}
/** @param {boolean} asButton */
Tab.prototype.createButton = function(asButton) {
	var button = null;
	if (asButton) {
		button = document.createElement("button");
	} else {
		button = document.createElement("a");
		button.href = "#" + this.content.id;
	}
	button.className = "tab-button";
	if (asButton) {
		button.type = "button";
		button.setAttribute("role", "tab");
	}

	this.button = button;

	return button;
};

/** @param {string} title */
Tab.prototype.setTitle = function(title) {
	if (this.button) this.button.innerText = title;
};

/**
 * @param {HTMLElement} parent
 * @param {boolean} [hasButtons]
 */
function TabScroller(parent, hasButtons) {

	this.buttonHeader = hasButtons ? document.createElement("div") : null;

	this.element = document.createElement("div");

	this.element.className = "tab-scroller";
	/** @type {Tab[]} */
	this.tabs = [];

	this.container = this.element;

	if (hasButtons) {
		this.container = document.createElement("div");
		this.container.className = "tab-container";
		this.buttonHeader.className = "tab-header";
		this.container.appendChild(this.buttonHeader);
		this.container.appendChild(this.element);
		this.buttonHeader.setAttribute("role", "tablist");
	}

	if (parent) parent.appendChild(this.container);

	this.currentTab = -1;
	this.hashSyncEnabled = false;
	this.setupScollHandler();
}

/**
 * @param {HTMLElement} content
 * @param {string} [title]
 * @param {() => void} [onActivate]
 */
TabScroller.prototype.addTab = function(content, title, onActivate) {
	var index = this.tabs.length;
	var tab = new Tab(content, "tab-" + index);
	tab.onActivate = onActivate || null;
	if (this.buttonHeader) tab.content.setAttribute("aria-labelledby", "tab-button-" + index);
	this.tabs.push(tab);
	
	this.element.appendChild(tab.content);
	
	if (this.buttonHeader) {
		var button = tab.createButton(true);
		button.id = "tab-button-" + index;
		button.setAttribute("aria-controls", tab.content.id);
		button.addEventListener("click", () => this.activateTab(index, true));
		this.buttonHeader.appendChild(button);
		if (title) tab.setTitle(title);
	}

	if (this.tabs.length === 1) this.activateTab(0, false);
};

TabScroller.prototype.restoreFromHash = function() {
	var hash = window.location.hash.slice(1);
	var index = this.tabs.findIndex(tab => tab.content.id === hash);
	if (index >= 0) {
		this.activateTab(index, false, false);
		this.element.scrollLeft = index * this.element.clientWidth;
	}
	this.hashSyncEnabled = true;
	return index >= 0;
};

TabScroller.prototype.setupScollHandler = function() {
	var self = this;
	this.element.addEventListener("scroll", function() {
		if (!self.element.clientWidth || self.tabs.length === 0) return;
		var index = Math.round(self.element.scrollLeft / self.element.clientWidth);
		index = Math.max(0, Math.min(index, self.tabs.length - 1));
		self.activateTab(index, false);
	}, { passive: true });
};

/** @param {number} index @param {boolean} [scrollToTab] @param {boolean} [updateHash] */
TabScroller.prototype.activateTab = function(index, scrollToTab, updateHash) {
	var tab = this.tabs[index];
	if (!tab) return;

	var changed = this.currentTab !== index;
	this.currentTab = index;
	this.tabs.forEach(function(item, itemIndex) {
		if (!item.button) return;
		var active = itemIndex === index;
		item.button.classList.toggle("active", active);
		item.button.setAttribute("aria-selected", String(active));
		item.button.tabIndex = active ? 0 : -1;
	});

	if (this.hashSyncEnabled && updateHash !== false && window.location.hash !== `#${tab.content.id}`) {
		var url = new URL(window.location.href);
		url.hash = tab.content.id;
		window.history.replaceState(window.history.state, "", url);
	}

	if (scrollToTab) {
		this.element.scrollTo({
			left: index * this.element.clientWidth,
			behavior: "smooth"
		});
	}

	if (changed && !tab.activated && typeof tab.onActivate === "function") {
		tab.activated = true;
		tab.onActivate();
	}
};