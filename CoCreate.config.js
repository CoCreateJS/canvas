module.exports = {
    organization_id: "",
    key: "",
    host: "",
    sources: [{
        array: "files",
        object: {
            name: "index.html",
            path: "/docs/canvas",
            pathname: "/docs/canvas/index.html",
            src: "{{./docs/index.html}}",
            host: ["*"],
            directory: "canvas",
            "content-type": "{{content-type}}",
            public: "true"
        }
    }]
};
