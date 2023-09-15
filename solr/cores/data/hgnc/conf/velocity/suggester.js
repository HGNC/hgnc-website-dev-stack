// categories
$(function () {
  $.widget("custom.catcomplete", $.ui.autocomplete, {
    _create: function () {
      this._super();
      this.widget().menu(
        "option",
        "items",
        "> :not(.ui-autocomplete-category)"
      );
    },
    _renderItem: function (ul, item) {
      return $("<li>")
        .append($("<div>").append($("<a>").html(item.label)))
        .appendTo(ul);
    },
    _renderItemData: function (ul, item) {
      const openBold = /<b>/gi;
      const closeBold = /<\/b>/gi;
      let value = item.value.replace(openBold, "");
      value = value.replace(closeBold, "");
      item.value = value;
      return this._renderItem(ul, item).data("ui-autocomplete-item", item);
    },
    _renderMenu: function (ul, items) {
      var that = this,
        currentCategory = "";
      $.each(items, function (index, item) {
        var li;
        if (item.category != currentCategory) {
          ul.append(
            "<li class='ui-autocomplete-category'>" + item.category + "</li>"
          );
          currentCategory = item.category;
        }
        li = that._renderItemData(ul, item);
        if (item.category) {
          li.attr("aria-label", item.category + " : " + item.label);
        }
      });
    },
  });

  $("#q").catcomplete({
    delay: 0,
    source: function (req, res) {
      $.ajax({
        dataType: "json",
        url: "/solr/hgnc/suggest",
        traditional: true,
        data: {
          "suggest.q": req.term,
        },
        success: function (data) {
          const list = new Array();

          let numFound = data.suggest.symbolSuggester[req.term].numFound;
          let count = 1;
          while (data.suggest.symbolSuggester[req.term].suggestions.length) {
            const element = data.suggest.symbolSuggester[
              req.term
            ].suggestions.shift();
            list.push({
              label: element.term,
              category: `<b>Gene symbol</b> (${numFound})`,
              payload: `https://www.genenames.org/data/gene-symbol-report/#!/hgnc_id/${element.payload}`,
            });
            if (count === 10) {
              break;
            }
            count++;
          }

          count = 1;
          numFound = data.suggest.nameBlendSuggester[req.term].numFound;
          data.suggest.nameBlendSuggester[req.term].suggestions.sort((a, b) => {
            return b.weight - a.weight || a.term.length - b.term.length;
          });
          while (data.suggest.nameBlendSuggester[req.term].suggestions.length) {
            const element = data.suggest.nameBlendSuggester[
              req.term
            ].suggestions.shift();
            list.push({
              label: element.term,
              category: `<b>Gene name</b> (${numFound})`,
              payload: `https://www.genenames.org/data/gene-symbol-report/#!/hgnc_id/${element.payload}`,
            });
            if (count === 10) {
              break;
            }
            count++;
          }

          count = 1;
          numFound = data.suggest.groupNameBlendSuggester[req.term].numFound;
          data.suggest.groupNameBlendSuggester[req.term].suggestions.sort(
            (a, b) => {
              return b.weight - a.weight || a.term.length - b.term.length;
            }
          );
          while (
            data.suggest.groupNameBlendSuggester[req.term].suggestions.length
          ) {
            const element = data.suggest.groupNameBlendSuggester[
              req.term
            ].suggestions.shift();
            list.push({
              label: element.term,
              category: `<b>Group</b> (${numFound})`,
              payload: `https://www.genenames.org/data/genegroup/#!/group/${element.payload}`,
            });
            if (count === 10) {
              break;
            }
            count++;
          }

          count = 1;
          numFound = data.suggest.pageTitleBlendSuggester[req.term].numFound;
          data.suggest.pageTitleBlendSuggester[req.term].suggestions.sort(
            (a, b) => {
              return b.weight - a.weight || a.term.length - b.term.length;
            }
          );
          while (
            data.suggest.pageTitleBlendSuggester[req.term].suggestions.length
          ) {
            const element = data.suggest.pageTitleBlendSuggester[
              req.term
            ].suggestions.shift();
            list.push({
              label: element.term,
              category: `<b>Page</b> (${numFound})`,
              payload: element.payload,
            });
            if (count === 10) {
              break;
            }
            count++;
          }

          res(list);
        },
      });
    },
    select: function (event, ui) {
      $(this).val(ui.item.value);
      window.location = ui.item.payload;
      //$(this).closest("form").trigger("submit");
      console.log(ui.item);
    },
  });
});
